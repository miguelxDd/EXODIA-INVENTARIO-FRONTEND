import { HttpHeaders } from '@angular/common/http';
import { HTTP_ERROR_MESSAGES } from '@core/constants';
import { forbiddenText, readApiError, serverMessage } from './api-error';

describe('readApiError', () => {
  it('should read the former body', () => {
    const read = readApiError({ status: 400, error: { exito: false, codigoError: 'INV-009', mensaje: 'cantidad: requerida' } });

    expect(read).toEqual(jasmine.objectContaining({
      estado: 400, codigo: 'INV-009', mensaje: 'cantidad: requerida', correlacion: null, accionNombre: null, errores: [],
    }));
  });

  it('should prefer the problem+json fields', () => {
    const read = readApiError({
      status: 422,
      headers: new HttpHeaders({ 'X-Correlation-Id': 'header-id-0001' }),
      error: {
        detail: 'Revisa la línea', mensaje: 'alias', codigo: 'VEN-422', codigoError: 'alias', correlacion: 'body-id-0001',
        errores: ['Falta la bodega', { campo: 'cantidad', mensaje: 'Debe ser positiva' }, 7],
      },
    });

    expect(read.mensaje).toBe('Revisa la línea');
    expect(read.codigo).toBe('VEN-422');
    expect(read.correlacion).toBe('body-id-0001');
    expect(read.errores).toEqual([
      { campo: null, mensaje: 'Falta la bodega' }, { campo: 'cantidad', mensaje: 'Debe ser positiva' },
    ]);
  });

  it('should fall back to the text of the status and to the correlation of the response or the request', () => {
    const offline = readApiError({ status: 0, error: null }, { sentCorrelation: 'sent-id-0001' });
    const gateway = readApiError(
      { status: 503, headers: new HttpHeaders({ 'X-Correlation-Id': 'header-id-0001' }), error: '<html></html>' },
      { sentCorrelation: 'sent-id-0001' },
    );

    expect(offline.mensaje).toBe(HTTP_ERROR_MESSAGES.NETWORK);
    expect(offline.mensajeServidor).toBeNull();
    expect(offline.correlacion).toBe('sent-id-0001');
    expect(gateway.mensaje).toBe(HTTP_ERROR_MESSAGES.SERVICE_UNAVAILABLE);
    expect(gateway.correlacion).toBe('header-id-0001');
  });

  it('should name the missing permission on a 403 and keep the screen text otherwise', () => {
    const denied = { status: 403, error: { detail: 'x', accionNombre: 'Aprobar ajustes', accionRequerida: 'inventario.ajuste.aprobar' } };

    expect(forbiddenText(denied, 'texto de la pantalla'))
      .toBe('Te falta el permiso «Aprobar ajustes». Pídeselo a un administrador de la empresa.');
    expect(forbiddenText({ status: 403, error: { mensaje: 'Permisos insuficientes' } }, 'texto de la pantalla'))
      .toBe('texto de la pantalla');
  });

  it('should read an already parsed text body', () => {
    expect(serverMessage({ status: 422, error: JSON.stringify({ mensaje: 'Sin código' }) })).toBe('Sin código');
  });

  it('should explain a module refusal and a company or branch that changed elsewhere', () => {
    const refused = readApiError({ status: 403, error: { codigo: 'ACC-104', detail: 'Acceso denegado' } }, { companyName: 'Demo' });

    expect(refused.mensaje).toBe(HTTP_ERROR_MESSAGES.NOT_ALLOWED('Demo'));
    for (const codigo of ['ACC-103', 'ACC-109']) {
      expect(readApiError({ status: 403, error: { codigo } }).mensaje).toBe(HTTP_ERROR_MESSAGES.CONTEXT_CHANGED);
    }
  });
});
