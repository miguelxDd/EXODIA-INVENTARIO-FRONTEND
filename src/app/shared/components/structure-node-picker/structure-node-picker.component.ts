// Uso: <app-structure-node-picker formControlName="nodoId" [bodegaId]="id" [onlyWithChildren]="false" (picked)="..." /> (guarda el id del nodo de la estructura de la bodega).
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, forwardRef, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { catchError, of, switchMap, tap } from 'rxjs';
import { ESTRUCTURA_UI } from '@core/constants';
import { NodoArbolResponse, NodoResponse } from '@core/models';
import { StructureService } from '@core/services';
import { nodeChains, pathText } from '@core/utils/location-path';
import { allowedChildTypes } from '@core/utils/structure-hierarchy';
import { flattenNodes } from '@core/utils/structure-tree';

const UI = ESTRUCTURA_UI.LOCATION_PICKER;

@Component({
  selector: 'app-structure-node-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SelectModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => StructureNodePickerComponent), multi: true }],
  template: `
    <p-select
      [formControl]="control"
      [options]="options()"
      optionLabel="label"
      optionValue="id"
      [filter]="true"
      filterBy="label"
      [showClear]="true"
      [placeholder]="loading() ? ui.LOADING : placeholder()"
      [inputId]="inputId()"
      [loading]="loading()"
      [emptyMessage]="emptyMessage()"
      [filterPlaceholder]="ui.FILTER"
      [ariaLabel]="ui.NODE"
      appendTo="body"
      [style]="{ width: '100%' }"
      (onBlur)="onTouched()"
    />
    @if (failed()) {
      <small class="field-error" role="alert">{{ ui.LOAD_ERROR }}</small>
    }
  `,
})
export class StructureNodePickerComponent implements ControlValueAccessor {
  private readonly structure = inject(StructureService);
  private readonly destroyRef = inject(DestroyRef);
  private externallyDisabled = false;

  readonly bodegaId = input<number | null>(null);
  readonly placeholder = input<string>(UI.PLACEHOLDER);
  readonly inputId = input<string>();
  readonly onlyWithChildren = input(false);
  readonly nodeType = input<string | null>(null);
  readonly picked = output<NodoResponse | null>();

  readonly ui = UI;
  readonly control = new FormControl<number | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  private readonly tree = signal<NodoArbolResponse[]>([]);

  readonly nodes = computed(() => flattenNodes(this.tree()).filter(({ node }) =>
    (!this.onlyWithChildren() || allowedChildTypes(node.tipo).length > 0)
      && (this.nodeType() === null || node.tipo === this.nodeType())));

  private readonly chains = computed(() => nodeChains(this.tree()));
  readonly options = computed(() => this.nodes().map(({ node }) => ({
    id: node.id,
    label: `${pathText(this.chains().get(node.id) ?? [])} (${node.codigo})`,
  })));
  readonly emptyMessage = computed(() => (this.failed() ? UI.LOAD_ERROR : UI.EMPTY));

  private onChange: (value: number | null) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    toObservable(this.bodegaId).pipe(
      tap(() => { this.loading.set(true); this.failed.set(false); this.tree.set([]); }),
      switchMap(id => id == null ? of([]) : this.structure.tree(id).pipe(
        catchError(() => { this.failed.set(true); return of([]); }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(tree => {
      this.tree.set(tree);
      this.loading.set(false);
      const current = this.control.value;
      if (current != null && !this.nodes().some(({ node }) => node.id === current)) this.control.setValue(null);
    });

    effect(() => {
      this.bodegaId();
      untracked(() => this.syncDisabled());
    });

    effect(() => {
      this.nodeType();
      untracked(() => {
        const current = this.control.value;
        if (current != null && !this.loading() && !this.nodes().some(({ node }) => node.id === current)) this.control.setValue(null);
      });
    });

    this.control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.onChange(id);
      this.picked.emit(id == null ? null : this.nodes().find(({ node }) => node.id === id)?.node ?? null);
    });
  }

  writeValue(id: number | null): void {
    this.control.setValue(id, { emitEvent: false });
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void {
    this.externallyDisabled = disabled;
    this.syncDisabled();
  }

  private syncDisabled(): void {
    const disabled = this.externallyDisabled || this.bodegaId() == null;
    if (disabled) { this.control.disable({ emitEvent: false }); } else { this.control.enable({ emitEvent: false }); }
  }
}
