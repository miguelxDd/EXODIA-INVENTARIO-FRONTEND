import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Injector, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable, Subscription } from 'rxjs';
import { CLASE_CONSOLIDADA, CONSOLIDACION_UI, ELIMINACION_ESTADO, ELIMINACION_SEVERITY } from '@core/constants/consolidacion.constants';
import { ClaseConsolidada, Eliminacion, GrupoConsolidacion, PropuestaEliminaciones } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { gestionError } from '@core/utils/gestion-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { cuadra, descripcionLegible } from './eliminaciones';
import { command } from '@shared/utils/resource';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

function lineaForm() {
  return new FormGroup({
    cuentaGrupo: new FormControl('', { nonNullable: true, validators: Validators.required }),
    clase: new FormControl<ClaseConsolidada>('ACTIVO', { nonNullable: true }),
    debe: new FormControl(0, { nonNullable: true }),
    haber: new FormControl(0, { nonNullable: true }),
  });
}

@Component({
  selector: 'app-eliminaciones-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, SelectModule, TableModule, TagModule, LoadErrorComponent, RequiereDeshabilitarDirective,
    RequiereDirective, FormFieldComponent],
  templateUrl: './eliminaciones-section.component.html',
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .entry { border-bottom: 1px solid var(--p-content-border-color); padding-bottom: var(--space-sm); margin-bottom: var(--space-sm); }
    .entry header { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: center; }
    .line { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: var(--space-sm); align-items: start; margin-bottom: var(--space-sm); }
    .line > p-button { margin-top: 1.4rem; }
    .surface-panel + .surface-panel { margin-top: var(--space-md); }
  `,
})
export class EliminacionesSectionComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();
  private request?: Subscription;

  readonly group = input.required<GrupoConsolidacion>();
  readonly period = input.required<string>();

  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.ELIMINATIONS;
  readonly states = ELIMINACION_ESTADO;
  readonly severity = ELIMINACION_SEVERITY;
  readonly classes = (Object.keys(CLASE_CONSOLIDADA) as ClaseConsolidada[]).map(value => ({ value, label: CLASE_CONSOLIDADA[value] }));
  readonly items = signal<Eliminacion[]>([]);
  readonly differences = signal<PropuestaEliminaciones['diferencias']>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly acting = command(['descripcion', 'lineas.*.cuentaGrupo', 'lineas.*.clase', 'lineas.*.debe', 'lineas.*.haber']);
  readonly creating = signal(false);
  readonly description = new FormControl('', { nonNullable: true, validators: Validators.required });
  readonly lines = new FormArray([lineaForm(), lineaForm()]);

  constructor() {
    effect(() => {
      this.period();
      untracked(() => {
        this.differences.set([]);
        this.notice.set(null);
        this.acting.reset();
        this.load();
      });
    });
  }

  readable(description: string): string {
    return descripcionLegible(description, this.group().miembros);
  }

  classLabel(value: ClaseConsolidada): string {
    return CLASE_CONSOLIDADA[value];
  }

  name(companyId: number): string {
    return this.group().miembros.find(m => m.empresaId === companyId)?.nombre ?? '—';
  }

  balanced(): boolean {
    return cuadra(this.lines.getRawValue());
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.eliminaciones(this.group().id, this.period()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => { this.items.set(items); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  propose(): void {
    this.run(this.api.proponer(this.group().id, this.period()), proposal => {
      this.differences.set(proposal.diferencias);
      this.notice.set(this.ui.PROPOSED(proposal.eliminaciones.length));
      this.load();
    });
  }

  resolve(entry: Eliminacion, step: 'aprobar' | 'rechazar'): void {
    this.run(this.api.resolver(this.group().id, entry.id, step), () => {
      this.notice.set(step === 'aprobar' ? this.ui.APPROVED : this.ui.REJECTED);
      this.load();
    });
  }

  open(): void {
    this.description.reset();
    while (this.lines.length > 2) this.lines.removeAt(2);
    this.lines.reset();
    this.acting.reset();
    this.creating.set(true);
  }

  addLine(): void {
    this.lines.push(lineaForm());
  }

  save(): void {
    if (this.description.invalid || this.lines.invalid || !this.balanced()) {
      this.description.markAsTouched();
      this.lines.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const data = {
      periodo: this.period(),
      descripcion: this.description.value.trim(),
      lineas: this.lines.getRawValue().map(l => ({ ...l, cuentaGrupo: l.cuentaGrupo.trim(), debe: l.debe ?? 0, haber: l.haber ?? 0 })),
    };
    this.run(this.api.crearEliminacion(this.group().id, data, this.submission.keyFor(data)), () => {
      this.creating.set(false);
      this.notice.set(this.ui.CREATED);
      this.load();
    });
  }

  private run<T>(call: Observable<T>, done: (value: T) => void): void {
    if (this.acting.busy()) return;
    this.notice.set(null);
    this.acting.run(call, done);
  }
}
