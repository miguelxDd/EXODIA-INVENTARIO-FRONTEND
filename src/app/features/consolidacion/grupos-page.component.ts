import { ChangeDetectionStrategy, Injector, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { GrupoConsolidacion } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { gestionError } from '@core/utils/gestion-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { command } from '@shared/utils/resource';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

@Component({
  selector: 'app-grupos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, TableModule, LoadErrorComponent, RequiereDeshabilitarDirective, FormFieldComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button [label]="ui.NEW" icon="pi pi-plus" appRequiereDeshabilitar="consolidacion.grupo.administrar" (onClick)="open()" />
    </div>
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <div class="surface-panel">
      <p-table [value]="groups()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header><tr><th>{{ ui.CODE }}</th><th>{{ ui.NAME }}</th><th class="num">{{ ui.COMPANIES }}</th></tr></ng-template>
        <ng-template #body let-g>
          <tr><td><a [routerLink]="['/consolidacion', g.id]">{{ g.codigo }}</a></td><td>{{ g.nombre }}</td>
            <td class="num">{{ g.miembros.length }}</td></tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="3" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }

    <p-dialog [header]="ui.NEW" [visible]="creating()" (visibleChange)="creating.set($event)" [modal]="true" styleClass="dialog-sm">
      <form class="form-grid" [formGroup]="form" (ngSubmit)="save()" (keydown.enter)="save()">
        <app-form-field [label]="ui.CODE" for="group-code" [control]="form.controls.codigo" [error]="saving.of('codigo')">
          <input pInputText id="group-code" formControlName="codigo" maxlength="20" />
        </app-form-field>
        <app-form-field [label]="ui.NAME" for="group-name" [control]="form.controls.nombre" [error]="saving.of('nombre')">
          <input pInputText id="group-name" formControlName="nombre" maxlength="150" />
        </app-form-field>
        <span class="form-field">
          <span><p-checkbox formControlName="planComun" [binary]="true" inputId="common-plan" />
            <label for="common-plan"> {{ ui.COMMON_PLAN }}</label></span>
          <small>{{ ui.COMMON_PLAN_HINT }}</small>
        </span>
      </form>
      @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="creating.set(false)" />
        <p-button type="button" (onClick)="save()" [label]="ui.SAVE" [loading]="saving.busy()" />
      </ng-template>
    </p-dialog>
  `,
})
export class GruposPageComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = CONSOLIDACION_UI;
  readonly groups = signal<GrupoConsolidacion[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly creating = signal(false);
  readonly form = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: Validators.required }),
    nombre: new FormControl('', { nonNullable: true, validators: Validators.required }),
    planComun: new FormControl(false, { nonNullable: true }),
  });
  readonly saving = command(['codigo', 'nombre', 'planComun'], this.form);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: groups => { this.groups.set(groups); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  open(): void {
    this.form.reset();
    this.saving.reset();
    this.creating.set(true);
  }

  save(): void {
    if (this.saving.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { codigo, nombre, planComun } = this.form.getRawValue();
    const data = { codigo: codigo.trim(), nombre: nombre.trim(), planComun };
    this.saving.run(this.api.crear(data, this.submission.keyFor(data)),
      group => void this.router.navigate(['/consolidacion', group.id]));
  }
}
