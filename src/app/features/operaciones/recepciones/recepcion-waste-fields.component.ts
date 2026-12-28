import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { Observable, catchError, combineLatest, map, of, startWith, switchMap, timer } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { RecepcionService } from '@core/services';
import { quantityText } from '@core/utils/unidad-opcion';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

const UI = INVENTARIO_UI.RECEPCIONES;
const DELAY_MS = 300;

export interface WasteLine {
  readonly productoId: FormControl<number | null>;
  readonly cantidad: FormControl<number | null>;
  readonly cantidadMerma: FormControl<number | null>;
  readonly aplicarMermaSugerida: FormControl<boolean>;
}

type Suggestion = { state: 'none' | 'loading' | 'failed' } | { state: 'ready'; value: number };

const valueOf = <T>(control: FormControl<T>): Observable<T> => control.valueChanges.pipe(startWith(control.value));

@Component({
  selector: 'app-recepcion-waste-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, CheckboxModule, InputNumberModule, FormFieldComponent],
  template: `
    <app-form-field [label]="ui.WASTE" [for]="'rec-waste-' + index()" [control]="line().cantidadMerma" [hint]="hint()"
      [messages]="{ max: ui.WASTE_OVER, min: ui.WASTE_NEGATIVE }" [error]="error()">
      <p-inputNumber [inputId]="'rec-waste-' + index()" [formControl]="line().cantidadMerma" [min]="0" [maxFractionDigits]="6" />
    </app-form-field>
    <div class="form-check">
      <p-checkbox [inputId]="'rec-waste-auto-' + index()" [formControl]="line().aplicarMermaSugerida" [binary]="true" />
      <label [for]="'rec-waste-auto-' + index()">{{ ui.APPLY_SUGGESTED }}</label>
    </div>
  `,
  styles: `:host { display: contents; }`,
})
export class RecepcionWasteFieldsComponent {
  private readonly recepciones = inject(RecepcionService);

  readonly line = input.required<WasteLine>();
  readonly index = input.required<number>();
  readonly bodegaId = input<number | null>(null);
  readonly unit = input<string | null>(null);
  readonly error = input<string | null>(null);

  protected readonly ui = UI;

  private readonly suggestion = toSignal(combineLatest([toObservable(this.line), toObservable(this.bodegaId)]).pipe(
    switchMap(([line, bodegaId]) => combineLatest([valueOf(line.productoId), valueOf(line.cantidad)]).pipe(
      switchMap(([productoId, cantidad]) => this.suggest(productoId, bodegaId, cantidad)),
    )),
  ), { initialValue: { state: 'none' } as Suggestion });

  readonly hint = computed(() => {
    const suggestion = this.suggestion();
    switch (suggestion.state) {
      case 'none': return UI.WASTE_NEEDS_DATA;
      case 'loading': return UI.WASTE_LOADING;
      case 'failed': return UI.WASTE_ERROR;
      case 'ready': return UI.WASTE_SUGGESTED(quantityText(suggestion.value, this.unit() ?? undefined));
    }
  });

  private suggest(productoId: number | null, bodegaId: number | null, cantidad: number | null): Observable<Suggestion> {
    if (productoId == null || bodegaId == null || !cantidad || cantidad <= 0) return of<Suggestion>({ state: 'none' });
    return timer(DELAY_MS).pipe(
      switchMap(() => this.recepciones.mermaSugerida(productoId, bodegaId, cantidad)),
      map((value): Suggestion => ({ state: 'ready', value })),
      startWith<Suggestion>({ state: 'loading' }),
      catchError(() => of<Suggestion>({ state: 'failed' })),
    );
  }
}
