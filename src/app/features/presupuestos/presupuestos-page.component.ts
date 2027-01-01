import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { PRESUPUESTOS_UI, PRESUPUESTO_ESTADO, PRESUPUESTO_SEVERITY } from '@core/constants/presupuestos.constants';
import { Presupuesto, PresupuestoVersionResumen } from '@core/models/presupuestos.model';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { gestionError } from '@core/utils/gestion-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { command } from '@shared/utils/resource';
import { businessNow } from '@core/utils/business-date';
import { secondSignatureText } from '@core/utils/second-signature';

@Component({
  selector: 'app-presupuestos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, MessageModule, TableModule,
    TagModule, FormFieldComponent, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ subtitle() }}</p>
      </div>
      <p-button *appRequiere="'presupuestos.presupuesto.preparar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>

    @if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <div class="surface-panel">
      <p-table [value]="rows()" [loading]="loading()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.CODE }}</th><th>{{ ui.NAME }}</th><th>{{ ui.YEAR }}</th><th>{{ ui.VERSIONS }}</th><th>{{ ui.STATE }}</th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><a [routerLink]="['/presupuestos', row.id]">{{ row.codigo }}</a></td>
            <td>{{ row.nombre }}</td>
            <td>{{ row.ejercicio }}</td>
            <td>{{ row.versiones.length }}</td>
            <td>
              @if (latest(row); as v) { <p-tag [value]="labels[v.estado]" [severity]="severity[v.estado]" /> }
              @else { {{ ui.NO_CURRENT }} }
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="5" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }

    <p-dialog [header]="ui.NEW" [(visible)]="dialog" [modal]="true" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <app-form-field [label]="ui.CODE" for="pre-code" [control]="form.controls.codigo" [error]="saving.of('codigo')">
          <input pInputText id="pre-code" formControlName="codigo" maxlength="30" />
        </app-form-field>
        <app-form-field [label]="ui.NAME" for="pre-name" [control]="form.controls.nombre" [error]="saving.of('nombre')">
          <input pInputText id="pre-name" formControlName="nombre" maxlength="120" />
        </app-form-field>
        <app-form-field [label]="ui.YEAR" for="pre-year" [control]="form.controls.ejercicio" [error]="saving.of('ejercicio')">
          <input pInputText id="pre-year" type="number" min="2000" max="2999" formControlName="ejercicio" />
        </app-form-field>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="dialog.set(false)" />
        <p-button type="button" [label]="ui.SAVE" [loading]="saving.busy()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class PresupuestosPageComponent {
  private readonly api = inject(PresupuestoService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly ui = PRESUPUESTOS_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly labels = PRESUPUESTO_ESTADO;
  readonly severity = PRESUPUESTO_SEVERITY;
  readonly rows = signal<Presupuesto[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly dialog = signal(false);
  readonly form = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    ejercicio: new FormControl<number>(businessNow().getFullYear() + 1, {
      nonNullable: true, validators: [Validators.required, Validators.min(2000), Validators.max(2999)],
    }),
  });
  readonly saving = command(['codigo', 'nombre', 'ejercicio'], this.form);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => { this.rows.set(rows); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  latest(row: Presupuesto): PresupuestoVersionResumen | undefined {
    return row.versiones.find(v => v.estado === 'VIGENTE') ?? row.versiones.at(-1);
  }

  open(): void {
    this.form.reset();
    this.saving.reset();
    this.dialog.set(true);
  }

  submit(): void {
    if (this.saving.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const raw = this.form.getRawValue();
    const body = { codigo: raw.codigo.trim(), nombre: raw.nombre.trim(), ejercicio: Number(raw.ejercicio) };
    this.saving.run(this.api.crear(body, this.submission.keyFor(body)), created => {
      this.dialog.set(false);
      void this.router.navigate(['/presupuestos', created.id]);
    });
  }
}
