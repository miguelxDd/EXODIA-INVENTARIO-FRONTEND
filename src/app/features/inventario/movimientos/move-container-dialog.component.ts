// Uso: @if (open()) { <app-move-container-dialog [row]="row" (moved)="..." (closed)="..." /> }; sin [row] se elige el contenedor con el lector.
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { MOVEMENT_UI } from '@core/constants';
import { ContenedorStockResponse, ScanScopeVerdict } from '@core/models';
import { MovimientoService, ScanHandlerService, ScanScopeService, StockService } from '@core/services';
import { InventoryScanService } from '@core/services/scan/inventory-scan.service';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LocationLabelComponent } from '@shared/components/location-label/location-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { DestinationLocationComponent } from './destination-location.component';
import { MovementFieldErrors, isMovable, movementFieldErrors } from './movement-rules';

@Component({
  selector: 'app-move-container-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, TextareaModule, ScanInputDirective,
    ScanScopeBarComponent, FormFieldComponent, LocationLabelComponent, ProductoLabelComponent, DestinationLocationComponent,
  ],
  template: `
    <p-dialog [header]="leavingStandby() ? ui.FROM_STANDBY_TITLE : ui.MOVE_TITLE" [visible]="true" (visibleChange)="closed.emit()"
      [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate scanInput scanEditableOnly (scanned)="scans.handle($event)">
        <app-scan-scope-bar [message]="ui.SCAN_HINT_MOVE" />
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }

        <div class="form-grid form-grid--1">
          @if (container(); as current) {
            <div class="form-field">
              <span class="field-label">{{ ui.ORIGIN }}</span>
              <div class="origin">
                <code>{{ current.codigoBarras }}</code>
                <app-producto-label [id]="current.productoId" />
                @if (!row()) {
                  <p-button type="button" [label]="ui.ORIGIN_CHANGE" [text]="true" size="small" (onClick)="clearOrigin()" />
                }
              </div>
              <span class="field-label">{{ ui.CURRENT_LOCATION }}</span>
              <app-location-label [bodegaId]="current.bodegaId" [ubicacionId]="current.ubicacionId" />
            </div>
          } @else {
            <app-form-field [label]="ui.ORIGIN" for="move-origin" [error]="originError()">
              <div class="origin">
                <input pInputText id="move-origin" [formControl]="code" [placeholder]="ui.ORIGIN_PLACEHOLDER" autocomplete="off"
                  scanInput (scanned)="find($event)" (keydown.enter)="$event.preventDefault(); find(code.value)" />
                <p-button type="button" icon="pi pi-search" severity="secondary" [ariaLabel]="ui.ORIGIN_SEARCH" [loading]="finding()"
                  (onClick)="find(code.value)" />
              </div>
            </app-form-field>
          }

          <app-form-field [label]="ui.DESTINATION" for="move-destination"
            [error]="missingDestination() ? ui.DESTINATION_REQUIRED : (rejected().ubicacionId ?? null)">
            <app-destination-location [control]="form.controls.ubicacionId" [bodegaId]="container()?.bodegaId ?? null"
              [excludedId]="container()?.ubicacionId" [operativeOnly]="leavingStandby()" />
          </app-form-field>

          <app-form-field [label]="ui.COMMENTS" for="move-comments" [error]="rejected().comentarios ?? null">
            <textarea pTextarea id="move-comments" formControlName="comentarios" rows="2" maxlength="500"></textarea>
          </app-form-field>
        </div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ ui.SUBMIT_MOVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" [text]="true" severity="secondary" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.SUBMIT_MOVE" icon="pi pi-check" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .origin { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .origin input { flex: 1; min-width: 0; }
  `,
})
export class MoveContainerDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly movements = inject(MovimientoService);
  private readonly stock = inject(StockService);
  private readonly lecturas = inject(InventoryScanService);
  private readonly scopes = inject(ScanScopeService);
  protected readonly scans = inject(ScanHandlerService);

  readonly row = input<ContenedorStockResponse | null>(null);
  readonly moved = output<string>();
  readonly closed = output<void>();

  protected readonly ui = MOVEMENT_UI;
  readonly container = linkedSignal(() => this.row());
  readonly leavingStandby = computed(() => this.container()?.estadoCodigo === 'EN_STANDBY');
  readonly finding = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly originError = signal<string | null>(null);
  readonly missingDestination = signal(false);
  readonly rejected = signal<MovementFieldErrors>({});
  readonly code = new FormControl('', { nonNullable: true });
  private readonly destination = viewChild(DestinationLocationComponent);

  readonly form = new FormGroup({
    ubicacionId: new FormControl<number | null>(null),
    comentarios: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    this.scopes.bind({ handle: code => this.onScan(code) });
    this.form.controls.ubicacionId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.missingDestination.set(false));
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.rejected.set({}));
  }

  find(value: string): void {
    const code = value.trim();
    if (!code || this.finding()) return;
    this.finding.set(true);
    this.originError.set(null);
    this.lecturas.read(code).pipe(
      catchError((err: { status?: number }) => err.status === 404 ? of(null) : of(undefined)),
      switchMap(read => this.pick(code, read === undefined ? undefined : read?.tipo === 'CONTENEDOR' ? read.codigo : code)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.finding.set(false));
  }

  clearOrigin(): void {
    this.container.set(null);
    this.code.setValue('');
    this.form.controls.ubicacionId.setValue(null);
  }

  submit(): void {
    const container = this.container();
    const ubicacionDestinoId = this.form.controls.ubicacionId.value;
    if (this.saving()) return;
    if (!container) {
      this.originError.set(MOVEMENT_UI.ORIGIN_REQUIRED);
      focusFirstError(this.injector);
      return;
    }
    if (ubicacionDestinoId == null) {
      this.missingDestination.set(true);
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.rejected.set({});
    const request = { ubicacionDestinoId, comentarios: this.form.controls.comentarios.value.trim() || undefined };
    const call = this.leavingStandby()
      ? this.movements.sacarDeStandby(container.contenedorId, request)
      : this.movements.mover(container.contenedorId, request);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.moved.emit(container.codigoBarras),
      error: (err: unknown) => {
        this.saving.set(false);
        const message = codedErrorMessage(err, MOVEMENT_UI.MOVE_ERROR);
        const fields = movementFieldErrors(err, message);
        this.rejected.set(fields);
        if (Object.keys(fields).length) focusFirstError(this.injector);
        else this.error.set(message);
      },
    });
  }

  private onScan(code: string): Observable<ScanScopeVerdict> {
    return this.lecturas.read(code).pipe(
      switchMap(read => {
        if (read.tipo === 'CONTENEDOR') {
          if (this.row()) return of(this.scopes.notify('warn', MOVEMENT_UI.SCAN_NOT_ALLOWED));
          return this.pick(code, read.codigo);
        }
        if (read.tipo !== 'UBICACION') return of(this.scopes.notify('warn', MOVEMENT_UI.SCAN_NOT_LOCATION(code)));
        return this.chooseDestination(read.id, read.bodegaId);
      }),
      catchError((err: { status?: number }) => of(this.scopes.notify(err.status === 404 ? 'warn' : 'error',
        err.status === 404 ? MOVEMENT_UI.SCAN_NOT_LOCATION(code) : MOVEMENT_UI.SCAN_FAILED(code)))),
      map((): ScanScopeVerdict => 'handled'),
    );
  }

  private chooseDestination(id: number, bodegaId: number | undefined): Observable<unknown> {
    const container = this.container();
    const destination = this.destination();
    if (!container || !destination) return of(this.scopes.notify('warn', MOVEMENT_UI.ORIGIN_REQUIRED));
    if (bodegaId !== container.bodegaId) return of(this.scopes.notify('warn', MOVEMENT_UI.SCAN_OTHER_WAREHOUSE));
    return destination.choose(id).pipe(tap(chosen => {
      if (!chosen) this.scopes.notify('warn', MOVEMENT_UI.SCAN_NOT_ALLOWED);
    }));
  }

  // `registered` is undefined when the reading service failed.
  private pick(code: string, registered: string | undefined): Observable<unknown> {
    if (registered === undefined) {
      this.originError.set(MOVEMENT_UI.SCAN_FAILED(code));
      return of(null);
    }
    return this.stock.stockConsolidado({ codigoBarras: registered, tamanio: 1 }).pipe(
      tap(page => {
        const found = page.contenido[0];
        if (!found) this.originError.set(MOVEMENT_UI.ORIGIN_NOT_FOUND(code));
        else if (!isMovable(found)) this.originError.set(MOVEMENT_UI.ORIGIN_BLOCKED(found.codigoBarras));
        else {
          this.originError.set(null);
          this.form.controls.ubicacionId.setValue(null);
          this.container.set(found);
        }
      }),
      catchError(() => {
        this.originError.set(MOVEMENT_UI.SCAN_FAILED(code));
        return of(null);
      }),
    );
  }
}
