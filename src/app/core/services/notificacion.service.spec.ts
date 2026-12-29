import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { BACKGROUND_REQUEST } from '@core/utils/http-context';
import { NotificacionService } from './notificacion.service';
import { SupportNoticeService } from './support-notice.service';

const BASE = '/api/v1/notificaciones';

describe('NotificacionService', () => {
  let service: NotificacionService;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting()],
    });
    service = TestBed.inject(NotificacionService);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => requests.verify());

  const expectUrl = (end: string) => requests.expectOne(r => r.urlWithParams.endsWith(BASE + end));

  it('should page the inbox and unwrap the counter', () => {
    let total = 0;
    service.bandeja(true, 2, 20).subscribe();
    service.noLeidas().subscribe(value => total = value);

    expectUrl('/bandeja?soloNoLeidas=true&pagina=2&tamano=20').flush({ datos: { contenido: [] } });
    const counter = expectUrl('/bandeja/no-leidas');
    expect(counter.request.context.get(BACKGROUND_REQUEST)).toBeTrue();
    counter.flush({ datos: { total: 5 } });

    expect(total).toBe(5);
  });

  it('should not raise the support notice when the background counter fails', () => {
    const report = spyOn(TestBed.inject(SupportNoticeService), 'report');
    service.noLeidas().subscribe({ error: () => undefined });

    expectUrl('/bandeja/no-leidas').flush({}, { status: 500, statusText: 'Error' });

    expect(report).not.toHaveBeenCalled();
  });

  it('should send the version with templates, rules and sends', () => {
    service.actualizarPlantilla(3, 4, { asunto: 'a', cuerpo: 'b' }).subscribe();
    service.eliminarPlantilla(3, 4).subscribe();
    service.guardarRegla('a.b', null, {
      alReceptor: true, correoAUsuarios: false, canales: [], modulos: [], correos: [], reenviarInciertos: false, acciones: [],
    }).subscribe();
    service.restablecerRegla('a.b', 6).subscribe();
    service.envios({ destinatario: 'ana', desde: '2026-12-01', hasta: '2026-12-02', pagina: 0, tamano: 20 }).subscribe();
    service.reenviar(8, 2).subscribe();
    service.cerrarEnvio(8, 2, 'listo').subscribe();

    requests.expectOne(r => r.method === 'PUT' && r.urlWithParams.endsWith('/plantillas/3?version=4')).flush({});
    requests.expectOne(r => r.method === 'DELETE' && r.url.endsWith('/plantillas/3?version=4')).flush({});
    expectUrl('/reglas/a.b').flush({});
    requests.expectOne(r => r.method === 'DELETE' && r.url.endsWith('/reglas/a.b?version=6')).flush({});
    expectUrl('/envios?destinatario=ana&desde=2026-12-01&hasta=2026-12-02&pagina=0&tamano=20').flush({});
    expectUrl('/envios/8/reenviar?version=2').flush({});
    expect(expectUrl('/envios/8/cerrar?version=2').request.body).toEqual({ motivo: 'listo' });
  });

  it('should keep symbols of the discard reason', () => {
    service.descartarEvento('a/1', 'duplicado + 1 & otro').subscribe();

    const request = requests.expectOne(r => r.method === 'DELETE');
    const url = new URL(request.request.url, 'http://x');
    expect(url.pathname).toBe(`${BASE}/eventos-fallidos/a%2F1`);
    expect(url.searchParams.get('motivo')).toBe('duplicado + 1 & otro');
    request.flush(null);
  });
});
