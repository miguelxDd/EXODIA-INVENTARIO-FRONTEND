import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EstructuraEmpresaService } from './estructura-empresa.service';

describe('EstructuraEmpresaService', () => {
  let service: EstructuraEmpresaService;
  let http: HttpTestingController;
  const respond = (url: string, method: string) => {
    const request = http.expectOne(r => r.url.endsWith(url) && r.method === method).request;
    return request;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(EstructuraEmpresaService);
    http = TestBed.inject(HttpTestingController);
  });

  it('should send the idempotency key on both creations', () => {
    service.createBranch({ nombre: 'Sucursal 02', codEstable: 'S002' }, 'k1').subscribe();
    service.createRegister(2, {}, 'k2').subscribe();

    expect(respond('/configuracion/sucursales', 'POST').headers.get('Idempotency-Key')).toBe('k1');
    expect(respond('/configuracion/sucursales/2/puntos-venta', 'POST').headers.get('Idempotency-Key')).toBe('k2');
  });

  it('should ask for the registers along with the branches', () => {
    service.list(true).subscribe();

    const request = http.expectOne(r => r.url.endsWith('/configuracion/sucursales')).request;
    expect(request.params.get('incluirInactivas')).toBe('true');
    expect(request.params.get('conCajas')).toBe('true');
  });

  it('should use the activation routes of each record', () => {
    service.setBranchActive(2, false, { version: 1 }).subscribe();
    service.setRegisterActive(13, true, { version: 1 }).subscribe();

    respond('/configuracion/sucursales/2/desactivar', 'POST');
    respond('/configuracion/puntos-venta/13/activar', 'POST');
    http.verify();
  });

  it('should leave the absent history filters out of the query', () => {
    service.history({ pagina: 0, tamanio: 20, entidad: 'SUCURSAL' }).subscribe();

    const request = respond('/configuracion/historial', 'GET');
    expect(request.params.keys().sort()).toEqual(['entidad', 'pagina', 'tamanio']);
  });
});
