import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { RecepcionResponse, ScanScopeVerdict } from '@core/models';
import { InventoryScanService, RecepcionService, ScanHandlerService, ScanScopeService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { locationOptionLabel } from '@core/utils/location-path';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';

const UI = INVENTARIO_UI.RECEPCIONES;

@Component({
  selector: 'app-recepcion-ubicar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, SelectModule, FormFieldComponent,
    ScanScopeBarComponent, ScanInputDirective],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false" styleClass="dialog-md">
      <div class="form" scanInput scanEditableOnly (scanned)="scanHandler.handle($event)">
        <p>{{ ui.PUT_AWAY_HELP }}</p>
        @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
        @if (locationsFailed()) {
          <p-message severity="error" [text]="warehouseUi.LOCATIONS_ERROR" />
          <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="loadLocations(true)" />
        }
        <app-scan-scope-bar [message]="ui.PUT_AWAY_SCAN" />
        <app-form-field [label]="ui.PUT_AWAY_DESTINATION" for="ubicar-destino" [control]="destination">
          <p-select inputId="ubicar-destino" [formControl]="destination" [options]="options()" optionLabel="label" optionValue="id"
            [placeholder]="ui.PUT_AWAY_DESTINATION_PLACEHOLDER" [filter]="true" filterBy="label" [loading]="loading()"
            [emptyMessage]="ui.NO_LOCATIONS" appendTo="body" />
        </app-form-field>
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.PUT_AWAY_SUBMIT" icon="pi pi-arrow-right-arrow-left" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class RecepcionUbicarDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly recepciones = inject(RecepcionService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly scanner = inject(InventoryScanService);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly submission = new IdempotentSubmission();
  readonly scanHandler = inject(ScanHandlerService);

  readonly visible = model(false);
  readonly recepcion = input<RecepcionResponse | null>(null);
  readonly moved = output<string>();

  readonly ui = UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly warehouseUi = INVENTARIO_UI.WAREHOUSE;
  readonly destination = new FormControl<number | null>(null, Validators.required);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly title = computed(() => UI.PUT_AWAY_TITLE(this.recepcion()?.numeroRecepcion ?? ''));
  readonly options = computed(() => this.warehouses.locationsOf(this.recepcion()?.bodegaId)
    .map(u => ({ id: u.id, label: locationOptionLabel(this.warehouses.pathOfLocation(u), u.codigo) })));
  readonly locationsFailed = computed(() => this.warehouses.failedBodegas().has(this.recepcion()?.bodegaId ?? -1));
  readonly loading = computed(() => {
    const bodegaId = this.recepcion()?.bodegaId;
    return bodegaId != null && !this.locationsFailed() && !this.warehouses.locationsByBodega().has(bodegaId);
  });

  constructor() {
    this.scanScopes.bind({ handle: code => this.onScan(code) }, () => this.visible());
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.submission.reset();
        this.destination.reset();
        this.submitError.set(null);
        this.loadLocations();
      });
    });
  }

  loadLocations(force = false): void {
    this.warehouses.loadBodegas(force);
    this.warehouses.ensureLocations([this.recepcion()?.bodegaId], force);
  }

  submit(): void {
    const recepcion = this.recepcion();
    if (!recepcion || this.saving()) return;
    this.destination.markAsTouched();
    if (this.destination.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const destinationId = this.destination.value!;
    this.saving.set(true);
    this.submitError.set(null);
    this.recepciones.ubicarTodo(recepcion.id, destinationId, this.submission.keyFor([recepcion.id, destinationId]))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.saving.set(false);
          this.visible.set(false);
          this.moved.emit(UI.PUT_AWAY_DONE(result.total, recepcion.numeroRecepcion));
        },
        error: err => {
          this.saving.set(false);
          this.submitError.set(inventarioErrorMessage(err, UI.PUT_AWAY_ERROR));
        },
      });
  }

  private onScan(code: string): Observable<ScanScopeVerdict> {
    const bodegaId = this.recepcion()?.bodegaId;
    const reject = (): void => this.scanScopes.notify('warn', UI.PUT_AWAY_SCAN_OTHER(code));
    return this.scanner.read(code).pipe(
      tap(reading => {
        if (reading.tipo !== 'UBICACION' || (reading.bodegaId !== undefined && reading.bodegaId !== bodegaId)) return reject();
        this.destination.setValue(reading.id);
        this.scanScopes.notify('success', UI.PUT_AWAY_SCAN_READ(reading.codigo));
      }),
      map((): ScanScopeVerdict => 'handled'),
      catchError(() => {
        reject();
        return of<ScanScopeVerdict>('handled');
      }),
    );
  }
}
