import { inventarioErrorMessage } from './inventario-errors';

describe('inventarioErrorMessage', () => {
  const failure = (status: number, body: unknown) => ({ status, error: body });

  it('shows the business rule the API sent on 400 and 404', () => {
    expect(inventarioErrorMessage(failure(400, { codigo: 'INV-004', detail: 'Faltan contenedores por contar' }), 'genérico'))
      .toBe('Faltan contenedores por contar');
    expect(inventarioErrorMessage(failure(404, { mensaje: 'La venta no tiene salida registrada' }), 'genérico'))
      .toBe('La venta no tiene salida registrada');
  });

  it('names each field of a validation error', () => {
    const body = {
      codigo: 'INV-009', detail: 'lineas[1].cantidad: debe ser mayor que 0',
      errores: [{ campo: 'lineas[1].cantidad', mensaje: 'debe ser mayor que 0' }, { campo: 'bodegaId', mensaje: 'es obligatorio' }],
    };

    expect(inventarioErrorMessage(failure(400, body), 'genérico'))
      .toBe('Línea 2, cantidad: debe ser mayor que 0. Bodega: es obligatorio');
  });

  it('keeps the screen text when the API only names an internal id or says nothing', () => {
    expect(inventarioErrorMessage(failure(404, { detail: 'Contenedor con id 8 no encontrado' }), 'genérico')).toBe('genérico');
    expect(inventarioErrorMessage(failure(400, null), 'genérico')).toBe('genérico');
  });

  it('keeps the previous behaviour on conflicts', () => {
    expect(inventarioErrorMessage({ status: 409, userMessage: 'Referencia utilizada' }, 'genérico')).toBe('Referencia utilizada');
  });
});
