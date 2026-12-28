import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TransferenciaService, WarehouseCacheService } from '@core/services';
import { TransferenciaReceiveDialogComponent } from './transferencia-receive-dialog.component';

describe('TransferenciaReceiveDialogComponent', () => {
  it('should propose only what is still pending of each container', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: TransferenciaService, useValue: {} },
        {
          provide: WarehouseCacheService,
          useValue: { ensureLocations: () => undefined, locationsOf: () => [], locationsFailed: signal(false) },
        },
      ],
    });
    TestBed.overrideComponent(TransferenciaReceiveDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(TransferenciaReceiveDialogComponent);
    fixture.componentRef.setInput('transferencia', {
      bodegaDestinoId: 2,
      contenedores: [
        { contenedorId: 1, codigoBarras: 'A', cantidad: 2, recibido: false, cantidadRecibida: 1.5 },
        { contenedorId: 2, codigoBarras: 'B', cantidad: 1, recibido: false, cantidadRecibida: 1 },
      ],
    });
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();

    expect(fixture.componentInstance.rows.getRawValue().map(r => [r.code, r.cantidadRecibida])).toEqual([['A', 0.5]]);
  });
});
