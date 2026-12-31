import { TestBed } from '@angular/core/testing';
import { EMPTY, of, throwError } from 'rxjs';
import { MOVEMENT_UI } from '@core/constants';
import { ContenedorStockResponse } from '@core/models';
import { MovimientoService, ScanHandlerService, WarehouseCacheService } from '@core/services';
import { InventoryScanService } from '@core/services/scan/inventory-scan.service';
import { BulkMoveDialogComponent } from './bulk-move-dialog.component';

const row = (contenedorId: number, bodegaId = 4) => ({ contenedorId, bodegaId }) as ContenedorStockResponse;

describe('BulkMoveDialogComponent', () => {
  let movements: jasmine.SpyObj<MovimientoService>;

  beforeEach(() => {
    movements = jasmine.createSpyObj<MovimientoService>('MovimientoService', ['moverEnBloque']);
    TestBed.configureTestingModule({
      providers: [
        { provide: MovimientoService, useValue: movements },
        { provide: InventoryScanService, useValue: { read: () => EMPTY } },
        { provide: ScanHandlerService, useValue: {} },
        { provide: WarehouseCacheService, useValue: { loadBodegas: () => undefined, bodegaOptions: () => [] } },
      ],
    });
    TestBed.overrideComponent(BulkMoveDialogComponent, { set: { template: '', imports: [] } });
  });

  function open(rows: ContenedorStockResponse[]) {
    const fixture = TestBed.createComponent(BulkMoveDialogComponent);
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('should send the selected containers and reuse the key when retrying', () => {
    movements.moverEnBloque.and.returnValue(throwError(() => ({ status: 503 })));
    const dialog = open([row(1), row(2)]);
    dialog.form.controls.ubicacionId.setValue(9);

    dialog.submit();
    dialog.submit();

    const [first, second] = movements.moverEnBloque.calls.allArgs();
    expect(first[0]).toEqual({ ubicacionDestinoId: 9, contenedorIds: [1, 2], comentarios: undefined });
    expect(second[1]).toBe(first[1]);
  });

  it('should show the reason of the server when nothing was moved', () => {
    movements.moverEnBloque.and.returnValue(throwError(() => ({ status: 400, userMessage: 'Tiene reservas activas' })));
    const dialog = open([row(1)]);
    dialog.form.controls.ubicacionId.setValue(9);

    dialog.submit();

    expect(dialog.error()).toBe('Tiene reservas activas');
  });

  it('should ask for a destination before sending', () => {
    const dialog = open([row(1)]);

    dialog.submit();

    expect(movements.moverEnBloque).not.toHaveBeenCalled();
    expect(dialog.destinationError()).toBe(MOVEMENT_UI.DESTINATION_REQUIRED);
  });

  it('should not move a selection from several warehouses', () => {
    movements.moverEnBloque.and.returnValue(of({ total: 0, movimientos: [] }));
    const dialog = open([row(1, 4), row(2, 5)]);
    dialog.form.controls.ubicacionId.setValue(9);

    dialog.submit();

    expect(movements.moverEnBloque).not.toHaveBeenCalled();
  });
});
