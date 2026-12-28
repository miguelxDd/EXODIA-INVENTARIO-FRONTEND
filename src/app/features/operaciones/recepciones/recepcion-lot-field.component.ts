import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { catchError, debounceTime, distinctUntilChanged, merge, of, startWith, switchMap } from 'rxjs';
import { LoteResponse } from '@core/models';
import { LoteService } from '@core/services';
import { toLocalDate } from './recepcion-dates';

/** Lot number with the product's existing lots as suggestions; choosing one brings its expiry. */
@Component({
  selector: 'app-recepcion-lot-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, InputTextModule],
  template: `
    <input pInputText [id]="inputId()" [formControl]="lot()" [attr.list]="inputId() + '-options'" maxlength="100" autocomplete="off" />
    <datalist [id]="inputId() + '-options'">
      @for (option of options(); track option.id) { <option [value]="option.numeroLote"></option> }
    </datalist>
  `,
  styles: `input { width: 100%; }`,
})
export class RecepcionLotFieldComponent implements OnInit {
  private readonly lots = inject(LoteService);
  private readonly destroyRef = inject(DestroyRef);

  readonly inputId = input.required<string>();
  readonly lot = input.required<FormControl<string>>();
  readonly expiry = input.required<FormControl<Date | null>>();
  readonly product = input.required<FormControl<number | null>>();

  readonly options = signal<LoteResponse[]>([]);

  ngOnInit(): void {
    const product = this.product();
    const lot = this.lot();
    merge(product.valueChanges, lot.valueChanges).pipe(
      startWith(null),
      debounceTime(300),
      switchMap(() => product.value === null ? of(null) : of([product.value, lot.value.trim()].join('|'))),
      distinctUntilChanged(),
      switchMap(() => product.value === null ? of(null)
        : this.lots.buscar({ productoId: product.value, texto: lot.value.trim() || undefined, tamanio: 20 })
          .pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => {
      this.options.set(page?.contenido ?? []);
      const known = this.options().find(option => option.numeroLote === lot.value.trim());
      if (known?.fechaVencimiento && this.expiry().value === null) this.expiry().setValue(toLocalDate(known.fechaVencimiento));
    });
  }
}
