import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TESORERIA_UI } from '@core/constants';
import { TesoreriaService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';

const MAX_CONTENT = 500_000;

@Component({
  selector: 'app-conciliacion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [FundsLookup],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, TableModule,
    FormFieldComponent, LoadErrorComponent, RequiereDirective],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <div class="page-header"><div><h1>{{ ui.RECONCILIATION.TITLE }}</h1><p>{{ ui.RECONCILIATION.SUBTITLE }}</p></div></div>
    <div class="surface-panel">
      <div class="page-toolbar">
        <p-select inputId="con-cuenta" [options]="accountOptions()" [formControl]="account" optionLabel="label" optionValue="value"
          [filter]="true" filterBy="label" [placeholder]="ui.ACCOUNT" [ariaLabel]="ui.ACCOUNT" appendTo="body" />
      </div>
      @if (funds.error()) { <app-load-error [message]="funds.error()" (retry)="funds.loadAccounts()" /> }
      @if (!accountId()) {
        <p class="empty">{{ ui.RECONCILIATION.CHOOSE }}</p>
      } @else if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.NAME }}</th><th>{{ ui.RECONCILIATION.IMPORTED }}</th>
            <th class="num">{{ ui.RECONCILIATION.LINES }}</th><th class="num">{{ ui.RECONCILIATION.UNMATCHED }}</th></tr></ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/tesoreria/conciliacion', row.id]">{{ row.nombre }}</a></td>
              <td>{{ day(row.importadoEn) }}</td>
              <td class="num">{{ row.lineas?.length ?? 0 }}</td>
              <td class="num">{{ unmatched(row.lineas) }}</td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.RECONCILIATION.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    @if (accountId()) {
      <section *appRequiere="'tesoreria.conciliacion.gestionar'" class="surface-panel" aria-labelledby="importar">
        <h2 id="importar">{{ ui.RECONCILIATION.IMPORT }}</h2>
        @if (command.error()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
        <form class="form" [formGroup]="form" (ngSubmit)="import()">
          <div class="form-grid">
            <app-form-field [label]="ui.NAME" for="ext-nombre" [control]="form.controls.nombre" [error]="command.field('nombre')">
              <input pInputText id="ext-nombre" formControlName="nombre" maxlength="150" />
            </app-form-field>
            <app-form-field [label]="ui.RECONCILIATION.FILE" for="ext-archivo" [required]="true"
              [error]="localError() || command.field('contenido')">
              <input id="ext-archivo" type="file" accept=".csv,text/csv,text/plain" (change)="choose($event)" />
            </app-form-field>
            <app-form-field [label]="ui.RECONCILIATION.OPENING" for="ext-inicial" [control]="form.controls.saldoInicial"
              [error]="command.field('saldoInicial')">
              <p-inputnumber inputId="ext-inicial" formControlName="saldoInicial" mode="currency" currency="USD" locale="en-US" />
            </app-form-field>
            <app-form-field [label]="ui.RECONCILIATION.CLOSING" for="ext-final" [control]="form.controls.saldoFinal"
              [error]="command.field('saldoFinal')">
              <p-inputnumber inputId="ext-final" formControlName="saldoFinal" mode="currency" currency="USD" locale="en-US" />
            </app-form-field>
          </div>
          <div class="form-actions"><p-button type="submit" [label]="ui.RECONCILIATION.IMPORT" [loading]="command.busy()" /></div>
        </form>
      </section>
    }
  `,
})
export class ConciliacionPageComponent {
  private readonly api = inject(TesoreriaService);
  private readonly router = inject(Router);

  readonly funds = inject(FundsLookup);
  readonly ui = TESORERIA_UI;
  readonly command = injectCommand();
  readonly localError = signal('');
  private readonly injector = inject(Injector);
  private content = '';
  readonly account = new FormControl<number | null>(null);
  readonly accountId = toSignal(this.account.valueChanges, { initialValue: null });
  readonly accountOptions = computed(() => this.funds.accounts().map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` })));
  readonly form = new FormGroup({
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    saldoInicial: new FormControl<number | null>(null),
    saldoFinal: new FormControl<number | null>(null),
  });
  readonly resource = rxResource({ params: () => this.accountId() ?? undefined, stream: ({ params }) => this.api.extractos(params) });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value() : []);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));

  constructor() {
    this.funds.loadAccounts();
    this.account.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.command.clear());
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.command.clear());
  }

  day(value: string): string { return value.slice(0, 10).split('-').reverse().join('/'); }

  unmatched(lines: { coincidencia?: string | null }[] | undefined): number {
    return (lines ?? []).filter(l => !l.coincidencia).length;
  }

  async choose(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.localError.set('');
    this.command.clear();
    this.content = file ? await file.text() : '';
    if (file && !this.form.controls.nombre.value) this.form.controls.nombre.setValue(file.name.slice(0, 150));
  }

  import(): void {
    this.localError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    if (!this.content.trim() || this.content.length > MAX_CONTENT) {
      this.localError.set(this.content.trim() ? this.ui.RECONCILIATION.BIG_FILE : this.ui.RECONCILIATION.NO_FILE);
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    this.command.run(this.api.importarExtracto({ ...value, cuentaId: this.accountId()!, nombre: value.nombre.trim(), contenido: this.content }),
      this.ui.DONE, statement => void this.router.navigate(['/tesoreria/conciliacion', statement.id]));
  }
}
