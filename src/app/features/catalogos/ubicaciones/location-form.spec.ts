import { UbicacionResponse } from '@core/models';
import { createRequest, formValue, hasIdentity, locationForm, updateRequest } from './location-form';

const SAVED: UbicacionResponse = {
  id: 1, bodegaId: 2, codigo: 'A-01', nombre: 'A-01', tipoUbicacion: 'GENERAL', zona: 'A', pasillo: '01', ambiente: 'SECO',
  maximoContenedores: 4, permitePicking: true, permiteReserva: true, permiteCuarentena: false,
};

describe('location form', () => {
  it('should leave code and name to the server when a node and a position are given', () => {
    const value = { ...locationForm().getRawValue(), nodoId: 7, posicion: ' 01 ', zona: 'ignored' };

    const request = createRequest(2, value);

    expect(hasIdentity(value)).toBeTrue();
    expect(request).toEqual({
      bodegaId: 2, nodoId: 7, posicion: '01', tipoUbicacion: 'GENERAL',
      permitePicking: true, permiteReserva: true, permiteCuarentena: false,
    });
  });

  it('should need a code without a node', () => {
    expect(hasIdentity({ ...locationForm().getRawValue(), posicion: '01' })).toBeFalse();
  });

  it('should send nothing when nothing changed', () => {
    expect(updateRequest(SAVED, formValue(SAVED))).toEqual({});
  });

  it('should list the emptied fields instead of sending them', () => {
    const request = updateRequest(SAVED, { ...formValue(SAVED), ambiente: '', maximoContenedores: null, pasillo: ' ' });

    expect(request).toEqual({ limpiar: ['pasillo', 'ambiente', 'maximoContenedores'] });
  });

  it('should detach the node without sending the route it derived', () => {
    const inNode: UbicacionResponse = { ...SAVED, nodoId: 7 };

    const request = updateRequest(inNode, { ...formValue(inNode), nodoId: null });

    expect(request).toEqual({ limpiar: ['nodoId'] });
  });
});
