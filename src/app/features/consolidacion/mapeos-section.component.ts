import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { GrupoConsolidacion, MapeoCuenta } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ReferenciasStore } from '@shared/referencias/referencias.store';

function mapeoForm(m?: MapeoCuenta) {
  return new FormGroup({
    empresaId: new FormControl<number | null>(m?.empresaId ?? null, Validators.required),
    cuentaLocal: new FormControl(m?.cuentaLocal ?? '', { nonNullable: true, validators: Validators.required }),
    cuentaGrupo: new FormControl(m?.cuentaGrupo ?? '', { nonNullable: true, validators: Validators.required }),
    nombreGrupo: new FormControl(m?.nombreGrupo ?? '', { nonNullable: true, validators: Validators.required }),
    contraparteEmpresaId: new FormControl<number | null>(m?.contraparteEmpresaId ?? null),
  });
}

@Component({
  selector: 'app-mapeos-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReferenciasStore],
  imports: [ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, SelectModule, LoadErrorComponent,
    RequiereDeshabilitarDirective],
  template: `
    <p>{{ ui.LOCAL_HINT }}</p>
    @if (refs.failed().length) { <app-load-error [message]="labels.LOAD_ERROR" (retry)="refs.retry()" /> }
    @if (!count()) { <p class="empty-msg">{{ ui.EMPTY }}</p> }
    @for (row of rows.controls; track row; let i = $index) {
      <form class="mapping" [formGroup]="row" (ngSubmit)="save()">
        <label>{{ ui.COMPANY }}
          <p-select formControlName="empresaId" [options]="group().miembros" optionLabel="nombre" optionValue="empresaId"
            appendTo="body" fluid [ariaLabel]="ui.COMPANY" />
        </label>
        <label>{{ ui.LOCAL }}
          <p-select formControlName="cuentaLocal" [options]="refs.cuentaOptions()" optionLabel="label" optionValue="value"
            [editable]="true" appendTo="body" fluid [ariaLabel]="ui.LOCAL" />
        </label>
        <label>{{ ui.GROUP }} <input pInputText formControlName="cuentaGrupo" maxlength="30" /></label>
        <label>{{ ui.GROUP_NAME }} <input pInputText formControlName="nombreGrupo" maxlength="150" /></label>
        <label>{{ ui.COUNTERPART }}
          <p-select formControlName="contraparteEmpresaId" [options]="group().miembros" optionLabel="nombre" optionValue="empresaId"
            [placeholder]="ui.NONE" [showClear]="true" appendTo="body" fluid [ariaLabel]="ui.COUNTERPART" />
        </label>
        @if (editable) {
          <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true"
            [ariaLabel]="ui.REMOVE(row.controls.cuentaLocal.value)" (onClick)="remove(i)" />
        }
      </form>
    }
    @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
    @if (saved()) { <p-message severity="success" role="status" [text]="ui.SAVED" /> }
    <div class="action-buttons">
      @if (editable) { <p-button [label]="ui.ADD" icon="pi pi-plus" severity="secondary" (onClick)="add()" /> }
      <p-button [label]="ui.SAVE" icon="pi pi-save" [loading]="saving()"
        appRequiereDeshabilitar="consolidacion.grupo.administrar" (onClick)="save()" />
    </div>
  `,
  styles: `
    .mapping { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: var(--space-sm); align-items: end; margin-bottom: var(--space-sm); }
    .mapping label { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
  `,
})
export class MapeosSectionComponent implements OnInit {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly group = input.required<GrupoConsolidacion>();
  readonly changed = output<GrupoConsolidacion>();

  readonly refs = inject(ReferenciasStore);
  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.MAPPINGS;
  readonly editable = inject(SessionService).can('consolidacion.grupo.administrar');
  readonly rows = new FormArray<ReturnType<typeof mapeoForm>>([]);
  readonly count = signal(0);
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.refs.load('cuentas');
    this.group().mapeos.forEach(m => this.rows.push(mapeoForm(m)));
    this.count.set(this.rows.length);
    if (!this.editable) this.rows.disable();
  }

  add(): void {
    this.rows.push(mapeoForm());
    this.count.set(this.rows.length);
    this.saved.set(false);
  }

  remove(index: number): void {
    this.rows.removeAt(index);
    this.count.set(this.rows.length);
    this.saved.set(false);
  }

  save(): void {
    if (this.saving() || !this.editable) return;
    if (this.rows.invalid) {
      this.rows.markAllAsTouched();
      return;
    }
    const mappings = this.rows.getRawValue().map(r => ({
      ...r, empresaId: r.empresaId!, cuentaLocal: r.cuentaLocal.trim(), cuentaGrupo: r.cuentaGrupo.trim(), nombreGrupo: r.nombreGrupo.trim(),
    }));
    if (new Set(mappings.map(m => `${m.empresaId}:${m.cuentaLocal}`)).size !== mappings.length) {
      this.error.set(this.ui.REPEATED);
      return;
    }
    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);
    this.api.guardarMapeos(this.group().id, mappings).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: group => { this.saving.set(false); this.saved.set(true); this.changed.emit(group); },
      error: (e: unknown) => { this.saving.set(false); this.error.set(gestionError(e, this.labels.ACTION_ERROR)); },
    });
  }
}
