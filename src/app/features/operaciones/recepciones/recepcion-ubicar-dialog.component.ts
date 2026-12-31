import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { RecepcionResponse, ScanScopeVerdict } from '@core/models';
import { InventoryScanService, RecepcionService, ScanHandlerService, ScanScopeService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { DestinationLocationComponent } from '../../inventario/movimientos/destination-location.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = INVENTARIO_UI.RECEPCIONES;

@Component({
  selector: 'app-recepcion-ubicar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, FormFieldComponent,
    ScanScopeBarComponent, ScanInputDirective, DestinationLocationComponent],
  template: `
    <p-dialog [header]="title()" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false" styleClass="dialog-md">
      <div class="form" scanInput scanEditableOnly (scanned)="scanHandler.handle($event)">
        <p>{{ ui.PUT_AWAY_HELP }}</p>
        @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
        <app-scan-scope-bar [message]="ui.PUT_AWAY_SCAN" />
        <app-form-field [error]="fieldErrors.of('ubicacionDestinoId')" [label]="ui.PUT_AWAY_DESTINATION" for="ubicar-destino" [control]="destination">
          <app-destination-location inputId="ubicar-destino" [control]="destination" [bodegaId]="recepcion()?.bodegaId"
            [label]="ui.PUT_AWAY_DESTINATION" [placeholder]="ui.PUT_AWAY_DESTINATION_PLACEHOLDER" [emptyText]="ui.NO_LOCATIONS" />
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
  private readonly scanner = inject(InventoryScanService);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly submission = new IdempotentSubmission();
  readonly scanHandler = inject(ScanHandlerService);

  readonly visible = model(false);
  readonly recepcion = input<RecepcionResponse | null>(null);
  readonly moved = output<string>();

  readonly ui = UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly destination = new FormControl<number | null>(null, Validators.required);
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.destination]);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly title = computed(() => UI.PUT_AWAY_TITLE(this.recepcion()?.numeroRecepcion ?? ''));
  constructor() {
    this.scanScopes.bind({ handle: code => this.onScan(code) }, () => this.visible());
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.submission.reset();
        this.destination.reset();
        this.submitError.set(null);
      });
    });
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
          if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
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
