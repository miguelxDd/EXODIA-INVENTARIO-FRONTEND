import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MermaService } from './merma.service';
import { typeOptions } from './warehouse-setup.service';

describe('MermaService', () => {
  let service: MermaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(MermaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should page with pagina and tamanio', () => {
    service.list(2, 20).subscribe();

    http.expectOne(request => request.url.endsWith('/api/v1/mermas') && request.params.get('pagina') === '2'
      && request.params.get('tamanio') === '20').flush({ datos: null });
  });

  it('should send the key with a write off by product but not with its simulation', () => {
    const body = { productoId: 1, bodegaId: 2, unidadId: 3, cantidad: 1, motivoCodigo: 'ROTURA' as const };

    service.simulateByProduct(body).subscribe();
    service.registerByProduct(body, 'key-1').subscribe();

    const [simulation, command] = http.match(request => request.url.endsWith('/por-producto'));
    expect(simulation.request.headers.has('Idempotency-Key')).toBeFalse();
    expect(command.request.headers.get('Idempotency-Key')).toBe('key-1');
    simulation.flush({ datos: null });
    command.flush({ datos: null });
  });
});

describe('typeOptions', () => {
  const base = { nombreSistema: '', retirado: false, desactivable: true, efecto: '', despacha: true, reserva: true, exigeMotivo: false };

  it('should keep a switched off type only when it is the current one', () => {
    const types = [
      { ...base, codigo: 'B', nombre: 'Beta', activo: false, orden: 1 },
      { ...base, codigo: 'A', nombre: 'Alfa', activo: true, orden: 2 },
    ];

    expect(typeOptions(types, null, name => name).map(o => o.value)).toEqual(['A']);
    expect(typeOptions(types, 'B', name => `${name} (off)`)[0].label).toBe('Beta (off)');
  });
});
