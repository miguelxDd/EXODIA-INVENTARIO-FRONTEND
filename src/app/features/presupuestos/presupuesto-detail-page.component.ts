import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { PRESUPUESTOS_UI, PRESUPUESTO_ESTADO, PRESUPUESTO_SEVERITY } from '@core/constants/presupuestos.constants';
import { Presupuesto } from '@core/models/presupuestos.model';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { gestionError } from '@core/utils/gestion-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';

@Component({
  selector: 'app-presupuesto-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule,
    SelectModule, TableModule, TagModule, TextareaModule, FormFieldComponent, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ budget() ? budget()!.codigo + ' · ' + budget()!.nombre : ui.TITLE }}</h1>
        @if (budget()) { <p>{{ ui.YEAR }} {{ budget()!.ejercicio }}</p> }
      </div>
      <div class="action-buttons">
        <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/presupuestos" />
        <p-button *appRequiere="'presupuestos.presupuesto.preparar'" [label]="ui.NEW_VERSION" icon="pi pi-plus"
          [disabled]="!budget()" (onClick)="open()" />
      </div>
    </div>

    @if (loading()) {
      <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <p-table [value]="budget()!.versiones" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header><tr><th>{{ ui.VERSIONS }}</th><th>{{ ui.STATE }}</th><th>{{ ui.NOTE }}</th></tr></ng-template>
        <ng-template #body let-v>
          <tr>
            <td><a [routerLink]="['/presupuestos/versiones', v.id]">{{ ui.VERSION(v.numero) }}</a></td>
            <td><p-tag [value]="labels[state(v.estado)]" [severity]="severity[state(v.estado)]" /></td>
            <td>{{ v.nota }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="3" class="empty-msg">{{ ui.NO_LINES }}</td></tr></ng-template>
      </p-table>
    }

    <p-dialog [header]="ui.NEW_VERSION" [(visible)]="dialog" [modal]="true" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()">
        @if (saveError()) { <p-message severity="error" role="alert" [text]="saveError()!" /> }
        <app-form-field [label]="ui.COPY_FROM" for="copy-from">
          <p-select inputId="copy-from" formControlName="copiarDe" [options]="copyOptions()" optionLabel="label"
            optionValue="value" [showClear]="true" [placeholder]="ui.COPY_NONE" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.NOTE" for="version-note">
          <textarea pTextarea id="version-note" rows="3" formControlName="nota" maxlength="500"></textarea>
        </app-form-field>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="dialog.set(false)" />
        <p-button type="button" [label]="ui.SAVE" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class PresupuestoDetailPageComponent {
  private readonly api = inject(PresupuestoService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = PRESUPUESTOS_UI;
  readonly labels = PRESUPUESTO_ESTADO;
  readonly severity = PRESUPUESTO_SEVERITY;
  readonly budget = signal<Presupuesto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly dialog = signal(false);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly copyOptions = computed(() => (this.budget()?.versiones ?? [])
    .map(v => ({ value: v.id, label: `${this.ui.VERSION(v.numero)} · ${this.labels[v.estado]}` })));
  readonly form = new FormGroup({
    copiarDe: new FormControl<number | null>(null),
    nota: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    this.load();
  }

  state(value: unknown): keyof typeof PRESUPUESTO_ESTADO { return value as keyof typeof PRESUPUESTO_ESTADO; }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: budget => { this.budget.set(budget); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  open(): void {
    this.form.reset({ copiarDe: this.budget()?.versiones.at(-1)?.id ?? null, nota: '' });
    this.saveError.set(null);
    this.dialog.set(true);
  }

  submit(): void {
    if (this.saving()) return;
    const raw = this.form.getRawValue();
    const body = { nota: raw.nota.trim() || null, copiarDe: raw.copiarDe };
    this.saving.set(true);
    this.saveError.set(null);
    this.api.nuevaVersion(this.id, body, this.submission.keyFor(body)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: version => {
        this.saving.set(false);
        this.dialog.set(false);
        void this.router.navigate(['/presupuestos/versiones', version.id]);
      },
      error: (e: unknown) => { this.saving.set(false); this.saveError.set(gestionError(e, this.ui.ACTION_ERROR)); },
    });
  }
}
