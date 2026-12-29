import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { API } from '@core/constants';
import type { Alcance, Sucursal } from '@core/models';
import { allowedWarehouses, proposedBranch } from '@core/utils/scope-options';
import { BodegaService } from './bodega.service';
import { EstructuraEmpresaService } from './estructura-empresa.service';
import { ScopeOptionsService } from './scope-options.service';
import { SessionService } from './session.service';

describe('Allowed options', () => {
  const branch = (id: number, main: boolean): Sucursal => ({
    id, nombre: `Sucursal ${id}`, esCasaMatriz: main, activa: true,
    puntosVenta: [{ id: id * 10 }, { id: id * 10 + 1 }],
  } as Sucursal);
  const branches = [branch(1, true), branch(2, false), branch(3, false)];
  const warehouse = (id: number, sucursalId: number | null) => ({ id, codigo: `B${id}`, nombre: `Bodega ${id}`, sucursalId });
  const warehouses = [warehouse(1, 1), warehouse(2, 2), warehouse(3, 3)];
  const scope: Alcance = {
    sucursales: { modo: 'LISTA', ids: [2, 3] },
    bodegas: { modo: 'SUCURSALES', ids: [] },
    puntosVenta: { modo: 'LISTA', ids: [21] },
  };
  let current: Alcance | null;
  let active: number | null;
  let service: ScopeOptionsService;
  let http: HttpTestingController;

  beforeEach(() => {
    current = scope;
    active = null;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: SessionService, useValue: { scope: () => current, branchId: () => active } },
        { provide: EstructuraEmpresaService, useValue: { list: () => of(branches) } },
      ],
    });
    service = TestBed.inject(ScopeOptionsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('offers only the permitted branches and registers', async () => {
    const list = await firstValueFrom(service.branches());
    expect(list.map(b => [b.id, b.puntosVenta.map(p => p.id)])).toEqual([[2, [21]], [3, []]]);
  });

  it('narrows the warehouses to the active branch unless every permitted one is asked', async () => {
    active = 3;
    const bounded = firstValueFrom(service.warehouses());
    http.expectOne(API.BASE_URL + API.BODEGAS_OPCIONES).flush({ exito: true, datos: warehouses });
    expect((await bounded).map(w => w.id)).toEqual([3]);

    const permitted = firstValueFrom(service.warehouses(null));
    http.expectOne(API.BASE_URL + API.BODEGAS_OPCIONES).flush({ exito: true, datos: warehouses });
    expect((await permitted).map(w => [w.id, w.sucursal?.nombre])).toEqual([[2, 'Sucursal 2'], [3, 'Sucursal 3']]);
  });

  it('honors a list of warehouses over the branches', () => {
    const own: Alcance = { ...scope, bodegas: { modo: 'LISTA', ids: [1] } };
    expect(allowedWarehouses(warehouses, own, null).map(w => w.id)).toEqual([1]);
    expect(allowedWarehouses(warehouses, null, 2).map(w => w.id)).toEqual([2]);
  });

  it('reads the plain list filtered by scope when Inventory lacks the options route', async () => {
    current = { ...scope, sucursales: { modo: 'LISTA', ids: [2] } };
    const result = firstValueFrom(TestBed.inject(ScopeOptionsService).warehouses());
    http.expectOne(API.BASE_URL + API.BODEGAS_OPCIONES).flush({}, { status: 404, statusText: 'Not Found' });
    http.expectOne(API.BASE_URL + API.BODEGAS).flush({ exito: true, datos: [
      { id: 1, codigo: 'B1', nombre: 'Uno', sucursal: { id: 1, asignada: false } },
      { id: 2, codigo: 'B2', nombre: 'Dos', sucursal: { id: 2, asignada: true } },
    ] });
    expect((await result).map(w => w.id)).toEqual([2]);
  });

  it('keeps other failures of the options route', async () => {
    const result = firstValueFrom(TestBed.inject(BodegaService).opciones()).catch((e: { status: number }) => e.status);
    http.expectOne(API.BASE_URL + API.BODEGAS_OPCIONES).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(await result).toBe(503);
  });

  it('asks every warehouse for the scope editor, without falling back to the narrowed list', async () => {
    const result = firstValueFrom(TestBed.inject(BodegaService).opcionesParaAlcance()).catch((e: { status: number }) => e.status);
    http.expectOne(r => r.url === API.BASE_URL + API.BODEGAS_OPCIONES && r.params.get('paraAlcance') === 'true')
      .flush({}, { status: 404, statusText: 'Not Found' });
    expect(await result).toBe(404);
  });

  it('proposes the active branch, else the head office, else none', () => {
    expect(proposedBranch(branches, 2)).toBe(2);
    expect(proposedBranch(branches, null)).toBe(1);
    expect(proposedBranch([branch(2, false)], null)).toBeNull();
  });
});
