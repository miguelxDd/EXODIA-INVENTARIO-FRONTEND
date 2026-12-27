import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { UnidadResponse } from '@core/models';
import { UnidadService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { serverMessage } from '@core/utils/api-error';

interface Outcome {
  text?: string;
  exact?: string;
  error?: string;
}

@Component({
  selector: 'app-unit-converter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, InputNumberModule, SelectModule, FormFieldComponent],
  template: `
    <section class="surface-panel" aria-labelledby="converter-title">
      <h2 id="converter-title">{{ ui.TITLE }}</h2>
      @if (fromOptions().length === 0) {
        <p class="muted">{{ ui.UNAVAILABLE }}</p>
      } @else {
        <p class="muted">{{ ui.HINT }}</p>
        <form class="converter" [formGroup]="form">
          <app-form-field [label]="ui.QUANTITY" for="conv-qty">
            <p-inputnumber inputId="conv-qty" formControlName="quantity" [min]="0" [maxFractionDigits]="6" locale="en-US" />
          </app-form-field>
          <app-form-field [label]="ui.FROM" for="conv-from">
            <p-select inputId="conv-from" formControlName="from" [options]="fromOptions()" optionLabel="label" optionValue="id"
              [filter]="true" [placeholder]="ui.PLACEHOLDER" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.TO" for="conv-to">
            <p-select inputId="conv-to" formControlName="to" [options]="toOptions()" optionLabel="label" optionValue="id"
              [filter]="true" [placeholder]="ui.PLACEHOLDER" appendTo="body" />
          </app-form-field>
        </form>
        <div class="result" role="status">
          @if (outcome(); as o) {
            @if (o.error) {
              <span class="error">{{ o.error }}</span>
            } @else {
              <strong>{{ o.text }}</strong>
              @if (o.exact) { <span class="muted">{{ o.exact }}</span> }
            }
          } @else {
            <span class="muted">{{ ui.IDLE }}</span>
          }
        </div>
      }
    </section>
  `,
  styles: `
    h2 { margin: 0; font-size: 1.1rem; }
    p { margin: 0.25rem 0 0.75rem; }
    .converter { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr)); gap: 0.75rem; }
    .result { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.75rem; min-height: 1.75rem; margin-top: 0.75rem; }
    .result strong { font-size: 1.25rem; }
    .muted { color: var(--p-text-muted-color); }
    .error { color: var(--p-red-500); }
  `,
})
export class UnitConverterComponent {
  private readonly service = inject(UnidadService);

  readonly units = input.required<UnidadResponse[]>();
  readonly ui = CATALOGO_UI.UNITS.CONVERTER;

  readonly form = new FormGroup({
    quantity: new FormControl<number | null>(1),
    from: new FormControl<number | null>(null),
    to: new FormControl<number | null>(null),
  });

  private readonly value = toSignal(this.form.valueChanges.pipe(startWith(this.form.value)), { initialValue: this.form.value });
  private readonly convertible = computed(() => {
    const units = this.units().filter(u => u.magnitud !== 'OTRA');
    return units.filter(u => units.some(other => other.id !== u.id && other.magnitud === u.magnitud))
      .map(u => ({ ...u, label: `${u.codigo} · ${u.nombre}` }));
  });
  readonly fromOptions = this.convertible;
  readonly toOptions = computed(() => {
    const from = this.convertible().find(u => u.id === this.value().from);
    return from ? this.convertible().filter(u => u.magnitud === from.magnitud && u.id !== from.id) : [];
  });
  readonly outcome = signal<Outcome | null>(null);

  constructor() {
    this.form.controls.from.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const to = this.form.controls.to;
      if (!this.toOptions().some(u => u.id === to.value)) to.setValue(null);
    });
    this.form.valueChanges.pipe(
      debounceTime(250),
      map(() => this.form.getRawValue()),
      switchMap(({ quantity, from, to }) => {
        const source = this.convertible().find(u => u.id === from);
        const target = this.toOptions().find(u => u.id === to);
        if (!quantity || !source || !target) return of(null);
        return this.service.convertir(source.id, target.id, quantity).pipe(
          map(result => this.describe(result.cantidad, result.resultado, source, target)),
          catchError((err: HttpErrorResponse) => of<Outcome>({ error: serverMessage(err) ?? this.ui.ERROR })),
          startWith<Outcome>({ text: this.ui.LOADING }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(outcome => this.outcome.set(outcome));
  }

  private describe(quantity: number, result: number, source: UnidadResponse, target: UnidadResponse): Outcome {
    const shown = formatQuantity(result, target.decimales, target.decimales);
    const exact = formatQuantity(result);
    const rounded = Number(shown.replace(/,/g, '')) !== result;
    return {
      text: `${formatQuantity(quantity)} ${source.abreviatura || source.codigo} ${rounded ? '≈' : '='} ${shown} ${target.abreviatura || target.codigo}`,
      exact: rounded ? this.ui.EXACT(exact) : undefined,
    };
  }
}
