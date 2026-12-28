import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { LOCATIONS_UI, STRUCTURE_TYPE_LABELS } from '@core/constants';
import { NodeType, NodoPorCrear, UbicacionResponse, VistaPreviaUbicacion } from '@core/models';
import { UbicacionService, WarehouseCacheService, WarehouseSetupService, typeOptions } from '@core/services';
import { errorBody } from '@core/utils/api-error';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { pathText, routeText } from '@core/utils/location-path';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { StructureNodePickerComponent } from '@shared/components/structure-node-picker/structure-node-picker.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { createRequest, formValue, hasIdentity, locationForm, updateRequest } from './location-form';

const UI = LOCATIONS_UI.FORM;

interface Preview {
  readonly state: 'empty' | 'loading' | 'ready' | 'error';
  readonly data?: VistaPreviaUbicacion;
  readonly message?: string;
}

/** The only place where a location is created or edited. Create it when needed and destroy it on `closed`. */
@Component({
  selector: 'app-location-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectModule,
    FormFieldComponent, FormSectionComponent, StructureNodePickerComponent,
  ],
  templateUrl: './location-form-dialog.component.html',
  styleUrl: './location-form-dialog.component.scss',
})
export class LocationFormDialogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(UbicacionService);
  private readonly setup = inject(WarehouseSetupService);
  private readonly warehouses = inject(WarehouseCacheService);

  readonly bodegaId = input.required<number>();
  readonly location = input<UbicacionResponse | null>(null);
  readonly presetNodeId = input<number | null>(null);
  readonly saved = output<{ location: UbicacionResponse; message: string }>();
  readonly closed = output<void>();

  readonly ui = UI;
  readonly form = locationForm();
  readonly errors = serverFieldErrors([this.form]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly missingIdentity = signal(false);
  readonly missingNodes = signal<readonly string[] | null>(null);
  private readonly confirmPanel = viewChild<ElementRef<HTMLElement>>('confirmPanel');
  readonly preview = signal<Preview>({ state: 'empty' });

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly nodeId = computed(() => this.value().nodoId ?? null);
  readonly nodeRemoved = computed(() => this.location()?.nodoId != null && this.nodeId() == null);
  readonly textRoute = computed(() => this.nodeId() == null && this.location()?.nodoId == null);
  readonly title = computed(() => this.location() ? UI.EDIT_TITLE(this.location()!.codigo) : UI.NEW_TITLE);

  readonly zoneTypes = computed(() => typeOptions(this.setup.setup()?.tiposZona, this.location()?.tipoZona, UI.INACTIVE_TYPE));
  readonly locationTypes = computed(() =>
    typeOptions(this.setup.setup()?.tiposUbicacion, this.location()?.tipoUbicacion, UI.INACTIVE_TYPE));
  readonly zoneEffect = computed(() => this.zoneTypes().find(t => t.value === this.value().tipoZona)?.effect ?? '');
  readonly typeEffect = computed(() => this.locationTypes().find(t => t.value === this.value().tipoUbicacion)?.effect ?? '');

  ngOnInit(): void {
    this.setup.ensure();
    this.warehouses.loadBodegas();
    this.warehouses.ensureTrees([this.bodegaId()], true);
    const location = this.location();
    if (location) {
      this.form.reset(formValue(location));
      this.form.controls.codigo.disable();
      this.form.controls.codigoBarras.disable();
    } else {
      this.form.controls.nodoId.setValue(this.presetNodeId());
      this.watchPreview();
    }
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.missingNodes.set(null);
      this.missingIdentity.set(false);
      this.notice.set(null);
    });
  }

  readonly savedRoute = computed(() => {
    const location = this.location();
    return location ? routeText(this.warehouses.pathOfLocation(location), location.ruta) : '';
  });

  nodesToCreate(nodes: readonly NodoPorCrear[]): string[] {
    return nodes.map(n => UI.NODE_ITEM(STRUCTURE_TYPE_LABELS[n.tipo as NodeType] ?? n.tipo, n.codigo));
  }

  previewRoute(data: VistaPreviaUbicacion): string {
    const nodeId = data.nodoId ?? this.nodeId();
    const node = data.ruta && routeText(nodeId == null ? [] : this.warehouses.nodePathOf(nodeId, this.bodegaId()), data.ruta);
    const loose = this.textRoute() ? pathText(this.warehouses.pathOfLocation({
      id: 0, bodegaId: this.bodegaId(), codigo: data.codigo, nombre: data.nombre, zona: this.value().zona,
      pasillo: this.value().pasillo, estante: this.value().estante, nivel: this.value().nivel,
    }).slice(0, -1)) : '';
    return node ?? loose;
  }

  save(confirmNodes = false): void {
    if (this.saving()) return;
    this.error.set(null);
    this.notice.set(null);
    const value = this.form.getRawValue();
    const location = this.location();
    this.missingIdentity.set(!location && !hasIdentity(value));
    if (this.form.invalid || this.missingIdentity()) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const nodes = confirmNodes ? { crearNodos: true } : {};
    let request;
    if (location) {
      const change = updateRequest(location, value);
      if (!Object.keys(change).length) {
        this.notice.set(UI.UNCHANGED);
        return;
      }
      request = this.service.actualizar(location.id, { ...change, ...nodes });
    } else {
      request = this.service.crear({ ...createRequest(this.bodegaId(), value), ...nodes });
    }
    this.saving.set(true);
    this.errors.clear();
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.saving.set(false);
        this.saved.emit({ location: result, message: location ? UI.UPDATED(result.codigo) : UI.CREATED(result.codigo) });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const failure = err as { codigoError?: string; error?: unknown };
        if (failure.codigoError === 'INV-040') {
          const nodes = errorBody(failure.error)['nodosFaltantes'];
          this.missingNodes.set(Array.isArray(nodes) ? this.nodesToCreate(nodes as NodoPorCrear[]) : []);
          // The panel is at the end of a long form: without this the question goes unseen.
          afterNextRender(() => this.confirmPanel()?.nativeElement.focus(), { injector: this.injector });
        } else {
          this.error.set(codedErrorMessage(err, UI.ERROR));
          if (this.errors.show(err)) focusFirstError(this.injector);
        }
      },
    });
  }

  private watchPreview(): void {
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
      map(value => hasIdentity(value) && this.form.valid ? createRequest(this.bodegaId(), value) : null),
      debounceTime(350),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      switchMap(request => {
        if (!request) return of<Preview>({ state: 'empty' });
        return this.service.vistaPrevia(request).pipe(
          map((data): Preview => ({ state: 'ready', data })),
          catchError((err: unknown) => of<Preview>({ state: 'error', message: codedErrorMessage(err, UI.PREVIEW_ERROR) })),
          startWith<Preview>({ state: 'loading' }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(preview => this.preview.set(preview));
  }
}
