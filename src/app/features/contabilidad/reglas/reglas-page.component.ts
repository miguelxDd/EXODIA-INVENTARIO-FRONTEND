import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { BANDEJA_UI, CONTA_UI, REGLAS_UI } from '@core/constants';
import { CuentaContable, LineaRegla, ReglaContable, SimulacionRegla, VersionRegla } from '@core/models';
import { ContabilidadService, SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { command, resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { toIsoDate } from '../../compras/ordenes/orden-utils';
import { accountLabel } from '../plan/plan-tree';
import { CONTA_STYLES } from '../conta-styles';
import {
  RuleLineForm, completeLines, definitionInputs, fillRuleForm, pairGroup, pairsToRecord, ruleForm, ruleLineGroup, versionRequest,
} from './regla-form';
import { businessNow } from '@core/utils/business-date';
import { secondSignatureText } from '@core/utils/second-signature';

interface Simulation {
  regla: ReglaContable;
  numero: number;
  importes: FormArray<FormGroup<{ nombre: FormControl<string>; valor: FormControl<number | null> }>>;
  atributos: FormArray<FormGroup<{ nombre: FormControl<string>; valor: FormControl<string> }>>;
}

@Component({
  selector: 'app-reglas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, AccordionModule, ButtonModule, CheckboxModule, DialogModule,
    InputNumberModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule, TagModule, ToastModule,
    FormFieldComponent, LoadErrorComponent, UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective],
  templateUrl: './reglas-page.component.html',
  styles: CONTA_STYLES,
})
export class ReglasPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(MessageService);
  private readonly injector = inject(Injector);

  readonly ui = REGLAS_UI;
  readonly subtitle = secondSignatureText(this.ui.SUBTITLE, this.ui.SUBTITLE_EXEMPT);
  readonly common = CONTA_UI;
  readonly reasons = BANDEJA_UI.REASONS;
  readonly sides = Object.entries(CONTA_UI.SIDES).map(([value, label]) => ({ value, label }));
  readonly rules = resource<ReglaContable[]>();
  private readonly accounts = resource<CuentaContable[]>();
  readonly acting = command();
  readonly simulating = command();
  readonly search = new FormControl('', { nonNullable: true });
  private readonly term = toSignal(this.search.valueChanges, { initialValue: '' });
  /** null: closed; 'new': a new rule; otherwise the rule that gets another version. */
  readonly editing = signal<ReglaContable | 'new' | null>(null);
  readonly simulation = signal<Simulation | null>(null);
  readonly result = signal<SimulacionRegla | null>(null);
  readonly simulationDate = new FormControl(toIsoDate(businessNow()), { nonNullable: true, validators: [Validators.required] });
  readonly incomplete = signal(false);
  form = ruleForm();

  readonly accountOptions = computed(() => (this.accounts.data() ?? []).filter(c => c.imputable && c.activa)
    .map(c => ({ value: c.codigo, label: accountLabel(c) })));
  private readonly accountNames = computed(() => new Map((this.accounts.data() ?? []).map(c => [c.codigo, accountLabel(c)])));
  readonly visibleRules = computed(() => {
    const term = this.term().trim().toLowerCase();
    return (this.rules.data() ?? []).filter(r => !term || `${r.nombre} ${r.tipoEvento}`.toLowerCase().includes(term));
  });

  readonly saving = command([
    'codigo', 'nombre', 'tipoEvento', 'vigenteDesde', 'vigenteHasta', 'prioridad', 'definicion.concepto', 'definicion.lineas.*.sentido', 'definicion.lineas.*.importe', 'definicion.lineas.*.cuenta', 'version.vigenteDesde', 'version.vigenteHasta', 'version.prioridad', 'version.definicion.concepto', 'version.definicion.lineas.*.sentido', 'version.definicion.lineas.*.importe', 'version.definicion.lineas.*.cuenta',
  ]);

  constructor() {
    this.accounts.load(this.api.cuentas());
    this.load();
  }

  load(): void {
    this.rules.load(this.api.reglas());
  }

  /** A new rule sends the version nested; a new version of a rule sends it as the body. */
  versionError(path: string): string | null {
    return this.saving.of(path) ?? this.saving.of(`version.${path}`);
  }

  mine(version: VersionRegla): boolean {
    return !this.session.sinSegundaFirma() && version.creadoPor === this.session.userId();
  }

  lineText(line: LineaRegla): string {
    const name = (code: string) => this.accountNames().get(code) ?? code;
    const account = line.mapeo
      ? `${line.mapeo.atributo}: ${Object.entries(line.mapeo.cuentas).map(([v, c]) => `${v} → ${name(c)}`).join(', ')}`
      : name(line.cuenta ?? '');
    return `${CONTA_UI.SIDES[line.sentido]} · ${account} · ${line.importe}`;
  }

  conditionsText(version: VersionRegla): string {
    return Object.entries(version.definicion.condiciones ?? {}).map(([k, v]) => `${k} = ${v}`).join(', ');
  }

  openForm(rule: ReglaContable | 'new'): void {
    this.form = ruleForm();
    this.saving.reset();
    this.incomplete.set(false);
    if (rule !== 'new') {
      const latest = [...rule.versiones].sort((a, b) => b.numero - a.numero)[0];
      if (latest) fillRuleForm(this.form, latest);
      this.form.patchValue({ codigo: rule.codigo, nombre: rule.nombre, tipoEvento: rule.tipoEvento });
    }
    this.editing.set(rule);
  }

  addCondition(): void {
    this.form.controls.condiciones.push(pairGroup());
  }

  addLine(): void {
    this.form.controls.lineas.push(ruleLineGroup());
  }

  addMapping(line: RuleLineForm): void {
    line.controls.mapa.push(pairGroup());
  }

  save(): void {
    const rule = this.editing();
    if (rule === null) return;
    this.incomplete.set(!completeLines(this.form));
    if (this.form.invalid || this.incomplete()) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const version = versionRequest(this.form);
    const { codigo, nombre, tipoEvento } = this.form.getRawValue();
    this.saving.run(rule === 'new'
      ? this.api.crearRegla({ codigo, nombre: nombre.trim(), tipoEvento, version })
      : this.api.crearVersion(rule.id, version), () => {
      this.editing.set(null);
      this.toast.add({ severity: 'success', summary: this.ui.SAVED });
      this.load();
    });
  }

  change(rule: ReglaContable, version: VersionRegla, step: 'publicar' | 'retirar'): void {
    this.acting.run(this.api.cambiarVersion(rule.id, version.numero, step), () => {
      this.toast.add({ severity: 'success', summary: step === 'publicar' ? this.ui.PUBLISHED : this.ui.CONFIRM_RETIRE });
      this.load();
    });
  }

  openSimulation(rule: ReglaContable, version: VersionRegla): void {
    const inputs = definitionInputs(version.definicion);
    this.simulating.reset();
    this.result.set(null);
    this.simulation.set({
      regla: rule,
      numero: version.numero,
      importes: new FormArray(inputs.importes.map(nombre => new FormGroup({
        nombre: new FormControl(nombre, { nonNullable: true }),
        valor: new FormControl<number | null>(null),
      }))),
      atributos: new FormArray(inputs.atributos.map(nombre => new FormGroup({
        nombre: new FormControl(nombre, { nonNullable: true }),
        valor: new FormControl(version.definicion.condiciones?.[nombre] ?? '', { nonNullable: true }),
      }))),
    });
  }

  simulate(): void {
    const sim = this.simulation();
    if (!sim || this.simulationDate.invalid) return this.simulationDate.markAsTouched();
    const importes = Object.fromEntries(sim.importes.getRawValue().filter(i => i.valor !== null).map(i => [i.nombre, i.valor!]));
    const atributos = pairsToRecord(sim.atributos.getRawValue().filter(a => a.valor.trim())
      .map(a => ({ clave: a.nombre, valor: a.valor })));
    this.result.set(null);
    this.simulating.run(this.api.simular({
      tipoEvento: sim.regla.tipoEvento, fechaContable: this.simulationDate.value, importes, atributos,
      reglaId: sim.regla.id, numero: sim.numero,
    }), result => this.result.set(result));
  }
}
