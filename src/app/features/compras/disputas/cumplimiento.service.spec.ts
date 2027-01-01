import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Disputa } from '@core/models';
import { DisputaService, NotaProveedorService, OrdenCompraService } from '@core/services';
import { CumplimientoService, OpcionCumplimiento } from './cumplimiento.service';

const dispute = (resolucion: Disputa['resolucion']) =>
  ({ facturaId: 7, importeAcordado: 5, ordenId: 1, proveedorId: 2, creadoEn: '2027-01-05T10:00:00Z', resolucion } as Disputa);

describe('CumplimientoService', () => {
  function options(resolucion: Disputa['resolucion']): OpcionCumplimiento[] {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DisputaService,
          useValue: {
            devolucionesDeOrden: () => of([
              { id: 1, numero: 'DEV-1', estado: 'BORRADOR' }, { id: 2, numero: 'DEV-2', estado: 'DESPACHADA' },
            ]),
          },
        },
        {
          provide: NotaProveedorService,
          useValue: {
            deFactura: (id: number) => of(id !== 7 ? [] : [
              { id: 1, tipo: '05', estado: 'REGISTRADA', total: 5 }, { id: 2, tipo: '05', estado: 'ANULADA', total: 9 },
              { id: 3, tipo: '05', estado: 'REGISTRADA', total: 4 }, { id: 4, tipo: '06', estado: 'APROBADA', total: 9 },
            ]),
          },
        },
        {
          provide: OrdenCompraService,
          useValue: {
            recepcionesDeOrden: () => of([
              { id: 3, estado: 'CONFIRMADA', creadoEn: '2027-01-04T10:00:00Z' },
              { id: 4, estado: 'CONFIRMADA', creadoEn: '2027-01-06T10:00:00Z' },
              { id: 5, estado: 'ANULADA', creadoEn: '2027-01-07T10:00:00Z' },
            ]),
          },
        },
      ],
    });
    let result: OpcionCumplimiento[] = [];
    TestBed.inject(CumplimientoService).opciones(dispute(resolucion)).subscribe(list => (result = list));
    return result;
  }

  it('offers the credit notes in force of the disputed invoice that cover the agreement', () => {
    expect(options('NOTA_CREDITO').map(o => o.id)).toEqual([1]);
  });

  it('offers only the returns that left the warehouse', () => {
    expect(options('DEVOLUCION').map(o => o.label)).toEqual(['DEV-2']);
  });

  it('offers only the confirmed receptions made after the dispute', () => {
    expect(options('REPOSICION').map(o => o.id)).toEqual([4]);
  });
});
