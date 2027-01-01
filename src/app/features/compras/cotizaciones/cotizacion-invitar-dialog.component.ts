import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { COMPRAS_UI, COTIZACION_UI } from '@core/constants';
import { Cotizacion } from '@core/models';
import { CotizacionService } from '@core/services';
import { businessNow, dayStart } from '@core/utils/business-date';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UiError, fromIsoDate, serverDetail, toIsoDate } from '../ordenes/orden-utils';

@Component({
  selector: 'app-cotizacion-invitar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, MessageModule, FormFieldComponent,
    TerceroLabelComponent, TerceroPickerComponent],
  template: `
    <p-dialog [header]="ui.INVITE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" [draggable]="false" styleClass="dialog-md">
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      <div class="form">
        <app-form-field [label]="ui.INVITE_ADD" for="inv-proveedor" [error]="errors.of('proveedores')">
          <app-tercero-picker inputId="inv-proveedor" partyRole="PROVEEDOR" [formControl]="picked" />
        </app-form-field>
        <ul>
          @for (id of added(); track id) {
            <li>
              <app-tercero-label [id]="id" />
              <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                [ariaLabel]="ui.REMOVE($index + 1)" (onClick)="remove(id)" />
            </li>
          } @empty {
            <li class="muted">{{ ui.INVITE_NONE }}</li>
          }
        </ul>
        <app-form-field [label]="ui.CLOSING_DATE" for="inv-cierre" [error]="errors.of('fechaCierre')">
          <p-datepicker inputId="inv-cierre" [formControl]="closing" dateFormat="dd/mm/yy" [minDate]="today" [showIcon]="true" appendTo="body" />
        </app-form-field>
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.INVITE_SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    ul { list-style: none; margin: 0; padding: 0; }
    li { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class CotizacionInvitarDialogComponent {
  private readonly api = inject(CotizacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = COTIZACION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly quote = input.required<Cotizacion>();
  readonly saved = output<Cotizacion>();
  readonly closed = output<void>();

  readonly today = dayStart(businessNow());
  readonly added = signal<number[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly picked = new FormControl<number | null>(null);
  readonly closing = new FormControl<Date | null>(null);
  readonly errors = serverFieldErrors([this.picked, this.closing]);

  constructor() {
    this.picked.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      if (id === null) return;
      if (!this.quote().ofertas.some(o => o.proveedorId === id)) {
        this.added.update(list => list.includes(id) ? list : [...list, id]);
      }
      this.picked.reset();
    });
  }

  ngOnInit(): void {
    const date = this.quote().fechaCierre;
    if (date) this.closing.setValue(fromIsoDate(date));
  }

  remove(id: number): void {
    this.added.update(list => list.filter(other => other !== id));
  }

  save(): void {
    if (this.saving()) return;
    const quote = this.quote();
    const date = this.closing.value ? toIsoDate(this.closing.value) : undefined;
    const moved = date !== undefined && date !== quote.fechaCierre;
    if (!this.added().length && !moved) {
      this.error.set(this.ui.INVITE_EMPTY);
      return;
    }
    // The endpoint wants at least one supplier: re-inviting one changes nothing when only the date moves.
    const suppliers = this.added().length ? this.added() : [quote.ofertas[0].proveedorId];
    this.saving.set(true);
    this.error.set(null);
    this.errors.clear();
    this.api.invitar(quote.id, quote.version, suppliers, moved ? date : undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => this.saved.emit(updated),
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err)) this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
      },
    });
  }
}
