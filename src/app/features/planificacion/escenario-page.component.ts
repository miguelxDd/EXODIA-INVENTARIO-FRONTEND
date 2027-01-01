import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Injector, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import {
  CifraTipo, DRIVERS, ESCENARIO_ESTADO, ESCENARIO_SEVERITY, ESTADOS_PROYECTADOS, PLANIFICACION_UI, RUBROS, TIPO_ESCENARIO,
} from '@core/constants/planificacion.constants';
import { Comparativo, Driver, Escenario, MesProyectado, Proyeccion, Rubro, Supuesto, VersionEscenario } from '@core/models/planificacion.model';
import { PlanificacionService } from '@core/services/planificacion.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { periodoLabel, toPeriodo } from '@core/utils/periodo';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { CashChartComponent } from './cash-chart.component';
import { command } from '@shared/utils/resource';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { secondSignatureText } from '@core/utils/second-signature';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

type SupuestoForm = FormGroup<{
  driver: FormControl<Driver>;
  desde: FormControl<Date | null>;
  hasta: FormControl<Date | null>;
  valor: FormControl<number | null>;
}>;

const toDate = (periodo: string | null) => (periodo ? new Date(Number(periodo.slice(0, 4)), Number(periodo.slice(5, 7)) - 1, 1) : null);

export function supuestoForm(s?: Supuesto): SupuestoForm {
  return new FormGroup({
    driver: new FormControl<Driver>(s?.driver ?? 'CRECIMIENTO_INGRESOS', { nonNullable: true }),
    desde: new FormControl<Date | null>(toDate(s?.desde ?? null)),
    hasta: new FormControl<Date | null>(toDate(s?.hasta ?? null)),
    valor: new FormControl<number | null>(s?.valor ?? null, Validators.required),
  });
}

@Component({
  selector: 'app-escenario-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ApprovalNoteComponent, IsoDatePipe, CurrencyPipe, DecimalPipe, ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, DialogModule,
    InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule, SelectButtonModule, TableModule, TagModule, FormFieldComponent,
    ToastModule, LoadErrorComponent, RequiereDeshabilitarDirective, CashChartComponent],
  templateUrl: './escenario-page.component.html',
  styleUrl: './escenario-page.component.scss',
})
export class EscenarioPageComponent {
  private readonly api = inject(PlanificacionService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = PLANIFICACION_UI;
  readonly approveNote = secondSignatureText(this.ui.APPROVE_NOTE, this.ui.APPROVE_NOTE_EXEMPT);
  readonly types = TIPO_ESCENARIO;
  readonly states = ESCENARIO_ESTADO;
  readonly severity = ESCENARIO_SEVERITY;
  readonly statements = ESTADOS_PROYECTADOS;
  readonly statementOptions = ESTADOS_PROYECTADOS.map(e => ({ value: e.id, label: e.label }));
  readonly drivers = (Object.keys(DRIVERS) as Driver[]).map(value => ({ value, label: `${DRIVERS[value].label} (${DRIVERS[value].unit})` }));

  readonly scenario = signal<Escenario | null>(null);
  readonly version = signal<VersionEscenario | null>(null);
  readonly projection = signal<Proyeccion | null>(null);
  readonly compare = signal<Comparativo | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly projectionError = signal<string | null>(null);
  readonly compareError = signal<string | null>(null);
  readonly acting = command(['supuestos.*.driver', 'supuestos.*.desde', 'supuestos.*.hasta', 'supuestos.*.valor', 'nota']);
  readonly wrongRange = signal(-1);
  readonly dirty = signal(false);
  readonly approving = signal(false);
  readonly count = signal(0);

  readonly versionControl = new FormControl<number | null>(null);
  readonly statement = new FormControl<(typeof ESTADOS_PROYECTADOS)[number]['id']>('resultado', { nonNullable: true });
  readonly statementId = signal<(typeof ESTADOS_PROYECTADOS)[number]['id']>('resultado');
  readonly month = new FormControl<Date | null>(null);
  readonly note = new FormControl('', { nonNullable: true });
  readonly rows = new FormArray<SupuestoForm>([]);

  readonly editable = computed(() => this.version() !== null && this.version()!.estado !== 'APROBADA'
    && this.session.can('planificacion.escenario.preparar'));
  readonly versionOptions = computed(() => (this.scenario()?.versiones ?? [])
    .map(v => ({ value: v.id, label: `${this.ui.VERSION(v.numero)} · ${this.states[v.estado]}` })));
  readonly months = computed(() => this.projection()?.meses ?? []);
  // The API only compares months inside the projected horizon.
  readonly firstMonth = computed(() => toDate(this.months()[0]?.mes ?? null));
  readonly lastMonth = computed(() => toDate(this.months().at(-1)?.mes ?? null));
  readonly current = computed(() => this.statements.find(s => s.id === this.statementId())!);

  constructor() {
    this.versionControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      const version = this.scenario()?.versiones.find(v => v.id === id);
      if (version) this.select(version);
    });
    this.statement.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => this.statementId.set(id));
    this.month.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.loadCompare());
    this.rows.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.edited());
    this.note.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.edited());
    this.load();
  }

  rubroLabel(rubro: Rubro): string {
    return RUBROS[rubro];
  }

  label(periodo: string): string {
    return periodoLabel(periodo);
  }

  value(month: MesProyectado, key: string): number | null {
    const id = this.statementId();
    return (month[id] as Record<string, number | null>)[key];
  }

  kind(row: { type?: CifraTipo }): CifraTipo {
    return row.type ?? 'dinero';
  }

  load(selected?: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: scenario => {
        this.scenario.set(scenario);
        this.loading.set(false);
        const version = scenario.versiones.find(v => v.id === selected) ?? scenario.versiones.at(-1);
        if (version) this.select(version);
      },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  add(): void {
    this.rows.push(supuestoForm());
    this.count.set(this.rows.length);
  }

  remove(index: number): void {
    this.rows.removeAt(index);
    this.count.set(this.rows.length);
  }

  save(): void {
    const version = this.version();
    if (!version || this.acting.busy()) return;
    this.wrongRange.set(this.rows.controls.findIndex(({ value }) => !!value.desde && !!value.hasta && value.hasta < value.desde));
    if (this.rows.invalid || this.wrongRange() >= 0) {
      this.rows.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const assumptions = this.rows.getRawValue().map(r => ({
      driver: r.driver, desde: r.desde ? toPeriodo(r.desde) : null, hasta: r.hasta ? toPeriodo(r.hasta) : null, valor: r.valor!,
    }));
    this.acting.run(this.api.guardarSupuestos(version.id, assumptions, this.note.value.trim() || null), saved => {
      this.replace(saved);
      this.done(this.ui.SAVED);
    });
  }

  calculate(): void {
    const version = this.version();
    if (!version) return;
    this.acting.run(this.api.calcular(version.id), projection => {
      this.replace(projection.version);
      this.projection.set(projection);
      this.projectionError.set(null);
      this.done(this.ui.CALCULATED);
    });
  }

  approve(): void {
    const version = this.version();
    if (!version) return;
    this.acting.run(this.api.aprobar(version.id), approved => {
      this.approving.set(false);
      this.replace(approved);
      this.done(this.ui.APPROVED);
    }, () => this.approving.set(false));
  }

  newVersion(): void {
    const key = this.submission.keyFor({ versions: this.scenario()?.versiones.length });
    this.acting.run(this.api.nuevaVersion(this.id, key), created => {
      this.done(this.ui.NEW_VERSION_DONE);
      this.load(created.id);
    });
  }

  loadCompare(): void {
    const version = this.version();
    const month = this.month.value;
    this.compare.set(null);
    this.compareError.set(null);
    if (!version || !month || version.estado === 'BORRADOR') return;
    this.api.comparativo(version.id, toPeriodo(month)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: compare => this.compare.set(compare),
      error: (e: unknown) => this.compareError.set(gestionError(e, this.ui.LOAD_ERROR)),
    });
  }

  loadProjection(): void {
    const version = this.version();
    this.projection.set(null);
    this.projectionError.set(null);
    if (!version || version.estado === 'BORRADOR') return;
    this.api.proyeccion(version.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: projection => this.projection.set(projection),
      error: (e: unknown) => this.projectionError.set(gestionError(e, this.ui.LOAD_ERROR)),
    });
  }

  private select(version: VersionEscenario): void {
    this.version.set(version);
    this.versionControl.setValue(version.id, { emitEvent: false });
    this.acting.reset();
    this.rows.clear({ emitEvent: false });
    version.supuestos.forEach(s => this.rows.push(supuestoForm(s), { emitEvent: false }));
    this.note.setValue(version.nota ?? '', { emitEvent: false });
    if (!this.editable()) {
      this.rows.disable({ emitEvent: false });
      this.note.disable({ emitEvent: false });
    } else {
      this.note.enable({ emitEvent: false });
    }
    this.count.set(this.rows.length);
    this.dirty.set(false);
    this.compare.set(null);
    this.month.setValue(null, { emitEvent: false });
    this.loadProjection();
  }

  private replace(version: VersionEscenario): void {
    this.scenario.update(s => s && ({ ...s, versiones: s.versiones.map(v => (v.id === version.id ? version : v)) }));
    const projection = this.projection();
    this.select(version);
    if (version.estado !== 'BORRADOR' && projection) this.projection.set({ ...projection, version });
  }

  private edited(): void {
    this.dirty.set(true);
    this.wrongRange.set(-1);
    this.acting.reset();
  }

  private done(summary: string): void {
    this.toast.add({ severity: 'success', summary });
  }

}
