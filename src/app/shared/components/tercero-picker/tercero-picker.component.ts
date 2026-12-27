// Uso: <app-tercero-picker formControlName="terceroId" partyRole="PROVEEDOR" /> (guarda el id; partyRole opcional: 'CLIENTE' | 'PROVEEDOR').
import { ChangeDetectionStrategy, Component, DestroyRef, forwardRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI, REFERENCE_UI } from '@core/constants';
import { RolTercero, TerceroResponse } from '@core/models';
import { TerceroService } from '@core/services';

interface TerceroOption {
  id: number;
  label: string;
}

const toOption = (t: TerceroResponse): TerceroOption => ({ id: t.id, label: `${t.numDocumento} · ${t.nombre}` });

@Component({
  selector: 'app-tercero-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, AutoCompleteModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TerceroPickerComponent), multi: true }],
  template: `
    <p-autoComplete
      [formControl]="control"
      [suggestions]="options()"
      (completeMethod)="search($event)"
      optionLabel="label"
      [forceSelection]="true"
      [dropdown]="true"
      [minLength]="0"
      [placeholder]="placeholder()"
      [inputId]="inputId()"
      [invalid]="invalid()"
      [showClear]="true"
      [emptyMessage]="searchFailed() ? ui.SEARCH_ERROR : ui.NO_RESULTS"
      [ariaLabel]="ui.PARTY_PLACEHOLDER"
      (onBlur)="onTouched()"
      [style]="{ width: '100%' }"
      [inputStyle]="{ width: '100%' }"
    />
  `,
})
export class TerceroPickerComponent implements ControlValueAccessor {
  private readonly terceros = inject(TerceroService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queries = new Subject<string>();

  readonly partyRole = input<RolTercero>();
  readonly placeholder = input<string>(CATALOGO_UI.PICKER.PARTY_PLACEHOLDER);
  readonly inputId = input<string>();
  readonly invalid = input(false);

  readonly ui = CATALOGO_UI.PICKER;
  readonly control = new FormControl<TerceroOption | string | null>(null);
  readonly options = signal<TerceroOption[]>([]);
  readonly searchFailed = signal(false);

  private onChange: (value: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    this.queries.pipe(
      switchMap(texto => this.terceros.listar({ texto, rol: this.partyRole(), tamano: 10 }).pipe(
        tap(() => this.searchFailed.set(false)),
        catchError(() => { this.searchFailed.set(true); return of(null); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => this.options.set(page ? page.contenido.map(toOption) : []));

    this.control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      this.onChange(value !== null && typeof value === 'object' ? value.id : null);
    });
  }

  search(event: AutoCompleteCompleteEvent): void {
    this.queries.next(event.query);
  }

  writeValue(id: number | null): void {
    const current = this.control.value;
    if (id == null) {
      this.control.setValue(null, { emitEvent: false });
    } else if (typeof current !== 'object' || current?.id !== id) {
      this.control.setValue({ id, label: REFERENCE_UI.LOADING }, { emitEvent: false });
      this.terceros.obtenerPorId(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: t => this.control.setValue(toOption(t), { emitEvent: false }),
        error: () => this.control.setValue({ id, label: REFERENCE_UI.PICKER_LOAD_ERROR }, { emitEvent: false }),
      });
    }
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void {
    if (disabled) { this.control.disable({ emitEvent: false }); } else { this.control.enable({ emitEvent: false }); }
  }
}
