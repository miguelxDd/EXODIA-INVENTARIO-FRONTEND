import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { INVENTARIO_UI } from '@core/constants';
import { ConteoFisicoResponse } from '@core/models';
import { ContenedorCacheService, ConteoFisicoService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';

const UI = INVENTARIO_UI.CONTEOS;

@Component({
  selector: 'app-conteo-detail-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, TableModule, ContenedorPickerComponent],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [draggable]="false" [style]="{ width: '56rem', maxWidth: '96vw' }">
      @if (conteo(); as c) {
        <div class="dialog-form">
          <p class="muted">{{ bodegaLabel() }} · {{ stateLabel() }}</p>
          <h2 class="section-title">{{ ui.LINES }}</h2>
          <p-table [value]="c.lineas" styleClass="p-datatable-sm" dataKey="id">
            <ng-template pTemplate="header">
              <tr>
                <th>{{ ui.LINE_COLUMNS.CONTAINER }}</th>
                <th class="num">{{ ui.LINE_COLUMNS.SYSTEM }}</th>
                <th class="num">{{ ui.LINE_COLUMNS.COUNTED }}</th>
                <th class="num">{{ ui.LINE_COLUMNS.DIFF }}</th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-l>
              <tr>
                <td><code>{{ containers.codeOf(l.contenedorId) }}</code></td>
                <td class="num">{{ l.cantidadSistema }}</td>
                <td class="num">{{ l.cantidadContada }}</td>
                <td class="num">{{ l.diferencia }}</td>
              </tr>
            </ng-template>
            <ng-template pTemplate="emptymessage">
              <tr><td colspan="4" class="empty-msg">{{ ui.NO_LINES }}</td></tr>
            </ng-template>
          </p-table>

          @if (editable()) {
            <form [formGroup]="form" (ngSubmit)="register()" class="register">
              <div class="form-grid">
                <div class="form-field">
                  <label for="cd-cont">{{ form_.CONTAINER }}</label>
                  <app-contenedor-picker inputId="cd-cont" formControlName="contenedorId" [bodegaId]="c.bodegaId" [invalid]="invalid('contenedorId')" />
                </div>
                <div class="form-field">
                  <label for="cd-qty">{{ ui.COUNTED_QUANTITY }}</label>
                  <p-inputNumber inputId="cd-qty" formControlName="cantidadContada" [min]="0" [maxFractionDigits]="4" [invalid]="invalid('cantidadContada')" />
                </div>
                <div class="form-field line-remove">
                  <p-button type="submit" [label]="ui.REGISTER" icon="pi pi-plus" [loading]="saving()" />
                </div>
              </div>
            </form>
          }
          @if (message()) { <p-message [severity]="message()!.severity" [text]="message()!.text" /> }
        </div>
      }
      <ng-template #footer>
        <p-button type="button" [label]="form_.CLOSE" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .section-title { margin: 0; font-size: 1.1rem; }
    .num { text-align: right; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
    code { font-size: 0.85em; background: var(--p-content-hover-background); padding: 0.15em 0.4em; border-radius: 4px; }
    .register { border-top: 1px solid var(--p-content-border-color); padding-top: 1rem; }
  `],
  styleUrl: '../operacion-dialog.scss',
})
export class ConteoDetailDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly conteos = inject(ConteoFisicoService);
  private readonly warehouses = inject(WarehouseCacheService);
  readonly containers = inject(ContenedorCacheService);

  readonly visible = model(false);
  readonly conteo = input<ConteoFisicoResponse | null>(null);
  readonly updated = output<ConteoFisicoResponse>();

  readonly ui = UI;
  readonly form_ = INVENTARIO_UI.FORM;
  readonly saving = signal(false);
  readonly message = signal<{ severity: 'success' | 'error'; text: string } | null>(null);

  readonly editable = computed(() => this.conteo()?.estado === 'EN_PROGRESO');
  readonly title = computed(() => `${UI.COUNT_TITLE} ${this.conteo()?.numeroConteo ?? ''}`.trim());
  readonly bodegaLabel = computed(() => this.warehouses.bodegaLabel(this.conteo()?.bodegaId));
  readonly stateLabel = computed(() => UI.STATE_LABELS[this.conteo()?.estado ?? ''] ?? this.conteo()?.estado ?? '');

  readonly form = this.fb.group({
    contenedorId: new FormControl<number | null>(null, Validators.required),
    cantidadContada: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset();
        this.message.set(null);
      });
    });
  }

  invalid(name: 'contenedorId' | 'cantidadContada'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  register(): void {
    const conteo = this.conteo();
    if (!conteo || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.message.set(null);
    this.conteos.registrarLinea(conteo.id, { contenedorId: v.contenedorId!, cantidadContada: v.cantidadContada! })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.saving.set(false);
          this.form.reset();
          this.message.set({ severity: 'success', text: UI.REGISTERED });
          this.updated.emit(updated);
        },
        error: err => {
          this.saving.set(false);
          this.message.set({ severity: 'error', text: inventarioErrorMessage(err, UI.REGISTER_ERROR) });
        },
      });
  }
}
