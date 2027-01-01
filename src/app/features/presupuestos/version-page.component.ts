import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Injector, afterNextRender, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { PRESUPUESTOS_UI, PRESUPUESTO_ESTADO, PRESUPUESTO_SEVERITY } from '@core/constants/presupuestos.constants';
import { PasoVersion, VersionPresupuesto, LineaPresupuesto } from '@core/models/presupuestos.model';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { SessionService } from '@core/services/session.service';
import { readApiError } from '@core/utils/api-error';
import { gestionError } from '@core/utils/gestion-error';
import { mesesDe, periodoLabel } from '@core/utils/periodo';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ReferenciasStore } from '@shared/referencias/referencias.store';
import { FilaForm, claveDe, filasDe, lineasDe, nuevaFila, totalDe } from './lineas';
import { command } from '@shared/utils/resource';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { secondSignatureText } from '@core/utils/second-signature';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

const ROWS_PER_PAGE = 20;

@Component({
  selector: 'app-version-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, ReferenciasStore],
  imports: [ApprovalNoteComponent, CurrencyPipe, ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, MessageModule,
    ProgressSpinnerModule, SelectModule, TagModule, ToastModule, FormFieldComponent, LoadErrorComponent,
    MotivoDialogComponent, RequiereDeshabilitarDirective],
  templateUrl: './version-page.component.html',
  styleUrl: './version-page.component.scss',
})
export class VersionPageComponent {
  private readonly api = inject(PresupuestoService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly refs = inject(ReferenciasStore);

  readonly ui = PRESUPUESTOS_UI;
  readonly separationNote = secondSignatureText(this.ui.SOD_NOTE, this.ui.SOD_NOTE_EXEMPT);
  readonly labels = PRESUPUESTO_ESTADO;
  readonly severity = PRESUPUESTO_SEVERITY;
  readonly version = signal<VersionPresupuesto | null>(null);
  readonly budgetName = signal('');
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly acting = command(['lineas.*.importe']);
  private sent: readonly LineaPresupuesto[] = [];
  readonly page = signal(0);
  readonly rowCount = signal(0);
  readonly dirty = signal(false);
  readonly confirming = signal<PasoVersion | null>(null);
  readonly rejecting = signal(false);

  rows = new FormArray<FilaForm>([]);
  readonly newRow = new FormGroup({
    cuenta: new FormControl<string | null>(null, Validators.required),
    centroCostoId: new FormControl<number | null>(null),
    proyectoId: new FormControl<number | null>(null),
    sucursalId: new FormControl<number | null>(null),
  });
  readonly rowError = signal<string | null>(null);

  readonly editable = computed(() => this.version()?.estado === 'BORRADOR' && this.session.can('presupuestos.presupuesto.preparar'));
  readonly months = computed(() => {
    const year = this.version()?.ejercicio;
    return year ? mesesDe(year).map(periodo => periodoLabel(periodo).split(' ')[0]) : [];
  });
  readonly pages = computed(() => Math.max(1, Math.ceil(this.rowCount() / ROWS_PER_PAGE)));

  constructor() {
    this.refs.load('cuentas', 'centros', 'proyectos', 'sucursales');
    this.load();
  }

  visibleRows(): { row: FilaForm; index: number }[] {
    const start = this.page() * ROWS_PER_PAGE;
    return this.rows.controls.slice(start, start + ROWS_PER_PAGE).map((row, i) => ({ row, index: start + i }));
  }

  total(row: FilaForm): number {
    return totalDe(row.controls.meses.getRawValue());
  }

  grandTotal(): number {
    return totalDe(this.rows.controls.map(row => this.total(row)));
  }

  dimensions(row: FilaForm): string {
    const key = row.controls.clave.value;
    return [this.refs.centroLabel(key.centroCostoId), this.refs.proyectoLabel(key.proyectoId), this.refs.sucursalLabel(key.sucursalId)]
      .filter(Boolean).join(' · ');
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.version(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: version => {
        this.apply(version);
        this.loading.set(false);
        this.api.obtener(version.presupuestoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: budget => this.budgetName.set(`${budget.codigo} · ${budget.nombre}`),
          error: () => this.budgetName.set(this.ui.TITLE),
        });
      },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  addRow(): void {
    const raw = this.newRow.getRawValue();
    if (!raw.cuenta) {
      this.newRow.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const key = { ...raw, cuenta: raw.cuenta };
    if (this.rows.controls.some(row => claveDe(row.controls.clave.value) === claveDe(key))) {
      this.rowError.set(this.ui.DUPLICATE_ROW);
      return;
    }
    this.rowError.set(null);
    this.rows.push(nuevaFila(key));
    this.rowCount.set(this.rows.length);
    this.page.set(this.pages() - 1);
    this.dirty.set(true);
    this.newRow.reset();
  }

  removeRow(index: number): void {
    this.rows.removeAt(index);
    this.rowCount.set(this.rows.length);
    this.page.set(Math.min(this.page(), this.pages() - 1));
    this.dirty.set(true);
  }

  spread(row: FilaForm): void {
    const first = row.controls.meses.at(0).value;
    row.controls.meses.controls.forEach(control => control.setValue(first));
    this.dirty.set(true);
  }

  edited(): void {
    this.dirty.set(true);
  }

  save(): void {
    const version = this.version();
    if (!version || this.acting.busy()) return;
    if (this.rows.invalid) {
      this.page.set(Math.floor(this.rows.controls.findIndex(row => row.invalid) / ROWS_PER_PAGE));
      this.focusCell();
      return;
    }
    this.sent = lineasDe(this.rows.controls, version.ejercicio);
    this.run(this.api.guardarLineas(version.id, version.version, [...this.sent]), this.ui.LINES_SAVED);
  }

  cellError(row: FilaForm, month: number): string | null {
    const version = this.version();
    if (!version || !this.sent.length) return null;
    const key = claveDe(row.controls.clave.value);
    const periodo = mesesDe(version.ejercicio)[month];
    const index = this.sent.findIndex(line => claveDe(line) === key && line.periodo === periodo);
    return index < 0 ? null : this.acting.of(`lineas.${index}.importe`);
  }

  ask(step: PasoVersion): void {
    this.acting.reset();
    if (step === 'rechazar') this.rejecting.set(true);
    else if (this.ui.STEP_CONFIRM[step]) this.confirming.set(step);
    else this.move(step);
  }

  move(step: PasoVersion, motivo?: string): void {
    const version = this.version();
    if (!version || this.acting.busy()) return;
    this.run(this.api.paso(version.id, step, version.version, motivo), this.ui.STEP_DONE[step]);
  }

  private run(request: ReturnType<PresupuestoService['version']>, done: string): void {
    this.acting.run(request, version => {
      this.apply(version);
      this.rejecting.set(false);
      this.confirming.set(null);
      this.toast.add({ severity: 'success', summary: done });
    }, failure => {
      this.confirming.set(null);
      if (this.sent.length) this.focusCell();
      const { estado, codigo } = readApiError(failure);
      // A stale version has no rule code: reload it so the next attempt carries the current one.
      if (estado === 409 && codigo !== 'PRE-VER-006') this.load();
    });
  }

  private focusCell(): void {
    afterNextRender(() => document.querySelector<HTMLInputElement>('.budget-grid input.invalid')?.focus(), { injector: this.injector });
  }

  private apply(version: VersionPresupuesto): void {
    this.version.set(version);
    this.rows = new FormArray(filasDe(version.lineas, version.ejercicio));
    if (version.estado !== 'BORRADOR' || !this.session.can('presupuestos.presupuesto.preparar')) {
      this.rows.disable({ emitEvent: false });
    }
    this.rowCount.set(this.rows.length);
    this.page.set(Math.min(this.page(), this.pages() - 1));
    this.dirty.set(false);
  }
}
