import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { PROVEEDOR_UI } from '@core/constants';
import { CambioHomologacion, EstadoHomologacion, HomologacionRequest, PerfilProveedor, RiesgoProveedor } from '@core/models';
import { ProveedorComercialService, SessionService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';

@Component({
  selector: 'app-proveedor-homologacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, DatePickerModule, InputTextModule, MessageModule, SelectModule,
    TableModule, FormFieldComponent, UsuarioNombreComponent],
  template: `
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
    @if (profile().motivoEstado) { <p class="muted">{{ profile().motivoEstado }}</p> }
    @if (canApprove) {
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h2>{{ ui.APPROVAL.HEADING }}</h2>
        <p class="muted">{{ ui.APPROVAL.HELP }}</p>
        <div class="form-grid form-grid--2">
          <app-form-field [label]="ui.APPROVAL.NEW_STATE" for="ph-estado">
            <p-select inputId="ph-estado" formControlName="estado" [options]="states" optionLabel="label" optionValue="value" />
          </app-form-field>
          <app-form-field [label]="ui.RISK" for="ph-riesgo">
            <p-select inputId="ph-riesgo" formControlName="riesgo" [options]="risks" optionLabel="label" optionValue="value" [showClear]="true" />
          </app-form-field>
          <app-form-field [label]="ui.EXPIRES" for="ph-vence" [error]="errors.of('vence')">
            <p-datepicker inputId="ph-vence" formControlName="vence" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" />
          </app-form-field>
          <app-form-field [label]="ui.APPROVAL.REASON" for="ph-motivo" [error]="errors.of('motivo')">
            <input pInputText id="ph-motivo" formControlName="motivo" maxlength="500" />
          </app-form-field>
        </div>
        <p-button type="submit" [label]="ui.APPROVAL.SAVE" icon="pi pi-check" [loading]="saving()" />
      </form>
    }
    <h2>{{ ui.APPROVAL.HISTORY }}</h2>
    @if (history().length) {
      <p-table [value]="history()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.APPROVAL.DATE }}</th><th>{{ ui.STATE }}</th><th>{{ ui.RISK }}</th><th>{{ ui.EXPIRES }}</th><th>{{ ui.APPROVAL.REASON }}</th><th>{{ ui.APPROVAL.BY }}</th></tr>
        </ng-template>
        <ng-template #body let-change>
          <tr>
            <td>{{ change.fecha | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td>{{ stateName(change.estado) }}</td>
            <td>{{ riskName(change.riesgo) }}</td>
            <td>{{ change.vence | isoDate }}</td>
            <td>{{ change.motivo }}</td>
            <td><app-usuario-nombre [id]="change.usuario" /></td>
          </tr>
        </ng-template>
      </p-table>
    } @else {
      <p class="muted">{{ ui.APPROVAL.NO_HISTORY }}</p>
    }
  `,
  styles: `
    h2 { font-size: 1.15rem; }
    form p-button { display: block; margin-top: 0.75rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ProveedorHomologacionComponent {
  private readonly api = inject(ProveedorComercialService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = PROVEEDOR_UI;
  readonly profile = input.required<PerfilProveedor>();
  readonly changed = output<PerfilProveedor>();
  readonly stale = output<void>();
  readonly canApprove = inject(SessionService).can('compras.proveedor.homologar');
  readonly states = (Object.keys(PROVEEDOR_UI.STATES) as EstadoHomologacion[])
    .map(value => ({ value, label: PROVEEDOR_UI.STATES[value] }));
  readonly risks = (Object.keys(PROVEEDOR_UI.RISKS) as RiesgoProveedor[]).map(value => ({ value, label: PROVEEDOR_UI.RISKS[value] }));

  readonly history = signal<CambioHomologacion[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly form = new FormGroup({
    estado: new FormControl<EstadoHomologacion>('HOMOLOGADO', { nonNullable: true }),
    riesgo: new FormControl<RiesgoProveedor | null>(null),
    vence: new FormControl<Date | null>(null),
    motivo: new FormControl('', { nonNullable: true }),
  });
  readonly errors = serverFieldErrors([this.form]);

  constructor() {
    effect(() => {
      const profile = this.profile();
      untracked(() => {
        this.form.controls.riesgo.setValue(profile.riesgo);
        this.api.historial(profile.proveedorId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: history => this.history.set(history),
          error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
        });
      });
    });
  }

  stateName(value: EstadoHomologacion): string { return this.ui.STATES[value]; }
  riskName(value: RiesgoProveedor | null): string { return value ? this.ui.RISKS[value] : ''; }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.notice.set(null);
    this.errors.clear();
    const v = this.form.getRawValue();
    const request: HomologacionRequest = {
      version: this.profile().version,
      estado: v.estado,
      ...(v.riesgo ? { riesgo: v.riesgo } : {}),
      ...(v.vence ? { vence: toIsoDate(v.vence) } : {}),
      ...(v.motivo.trim() ? { motivo: v.motivo.trim() } : {}),
    };
    this.saving.set(true);
    this.api.homologar(this.profile().proveedorId, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => {
        this.saving.set(false);
        this.notice.set(this.ui.APPROVAL.SAVED);
        this.form.controls.motivo.setValue('');
        this.changed.emit(profile);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err)) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
        if (err.status === 409 && !serverDetail(err)) this.stale.emit();
      },
    });
  }
}
