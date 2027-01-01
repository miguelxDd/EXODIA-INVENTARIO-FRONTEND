import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { VENTAS_FISCAL_UI } from '@core/constants';
import { FiscalVenta, Venta } from '@core/models';
import { SessionService, VentaService } from '@core/services';
import { VentaFiscalComponent } from './venta-fiscal.component';

const rejected = { id: 7, numero: 'VE-000007', estado: 'DESPACHADA', estadoDte: 'RECHAZADO' } as Venta;
const fiscal: FiscalVenta = {
  situacion: 'RECHAZADO',
  incidencia: {
    estado: 'ABIERTA', causa: 'RECEPTOR', motivo: 'No existe', abiertaEn: '2026-12-29T10:00:00Z',
    venceEn: '2026-12-30T10:00:00Z', fueraDePlazo: false, resueltaEn: null,
  },
  documentos: [{
    intento: 0, tipoDocumento: '01', codigoGeneracion: 'A', numeroControl: 'DTE-01', estado: 'RECHAZADO',
    observaciones: 'No existe', registradoEn: '2026-12-29T10:00:00Z',
  }],
  correcciones: [],
};

describe('VentaFiscalComponent', () => {
  function create(failure?: number, can: (action: string) => boolean = () => true) {
    const ventas = jasmine.createSpyObj<VentaService>('VentaService', ['fiscal', 'reemitir']);
    ventas.fiscal.and.returnValue(of(fiscal));
    ventas.reemitir.and.returnValue(failure ? throwError(() => new HttpErrorResponse({ status: failure }))
      : of({ ...rejected, estado: 'FACTURADA', estadoDte: 'TRANSMITIDO' } as Venta));
    TestBed.configureTestingModule({
      providers: [
        { provide: VentaService, useValue: ventas },
        { provide: SessionService, useValue: { can } },
      ],
    });
    TestBed.overrideComponent(VentaFiscalComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(VentaFiscalComponent);
    fixture.componentRef.setInput('sale', rejected);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('explains the rejection and keeps the history', () => {
    const component = create();
    expect(component.pending()!.advice).toBe(VENTAS_FISCAL_UI.ADVICE.RECEPTOR);
    expect(component.history()[0].name).toBe(VENTAS_FISCAL_UI.FIRST_ATTEMPT);
  });

  it('offers the limited correction only to who cannot edit the whole record', () => {
    expect(create().canFixCustomer()).toBeFalse();
    TestBed.resetTestingModule();
    expect(create(undefined, action => action !== 'catalogo.tercero.editar').canFixCustomer()).toBeTrue();
  });

  it('asks to reissue after the customer is fixed', () => {
    const component = create(undefined, action => action !== 'catalogo.tercero.editar');
    const ask = spyOn(component, 'ask');
    component.customerFixed();
    expect(component.notice()).toBe(VENTAS_FISCAL_UI.CUSTOMER_FIXED);
    expect(ask).toHaveBeenCalled();
  });

  it('has a label and advice for a document without answer or invalidated', () => {
    for (const cause of ['SIN_RESPUESTA', 'INVALIDADO'] as const) {
      expect(VENTAS_FISCAL_UI.CAUSES[cause]).toBeTruthy();
      expect(VENTAS_FISCAL_UI.ADVICE[cause]).toBeTruthy();
    }
  });

  it('hands over the invoiced sale after reissuing', () => {
    const component = create();
    let updated: Venta | undefined;
    component.changed.subscribe(sale => updated = sale);
    component.reissue();
    expect(updated!.estado).toBe('FACTURADA');
    expect(component.notice()).toBe(VENTAS_FISCAL_UI.DONE);
  });

  it('says that retrying after no answer does not duplicate the document', () => {
    const component = create(503);
    component.reissue();
    expect(component.error()).toBe(VENTAS_FISCAL_UI.UNAVAILABLE);
  });
});
