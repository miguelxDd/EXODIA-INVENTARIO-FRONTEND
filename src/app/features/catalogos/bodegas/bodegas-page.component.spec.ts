import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, ActivatedRouteSnapshot, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { BodegaService, EstructuraEmpresaService, EtiquetaService, SessionService, WarehouseCacheService } from '@core/services';
import { Alcance, BodegaResponse, Sucursal } from '@core/models';
import { BodegasPageComponent } from './bodegas-page.component';

describe('BodegasPageComponent', () => {
  const branches = [
    { id: 10, nombre: 'Casa matriz', codEstable: 'M001', esCasaMatriz: true },
    { id: 11, nombre: 'Sucursal 02', codEstable: 'S002', esCasaMatriz: false },
  ] as Sucursal[];
  const unassigned: BodegaResponse = { id: 1, codigo: 'BC', nombre: 'Central', sucursal: { id: 10, nombre: 'Casa matriz', asignada: false } };
  const assigned: BodegaResponse = { id: 2, codigo: 'BS', nombre: 'Secundaria', sucursal: { id: 11, nombre: 'Sucursal 02', asignada: true } };
  let bodegas: jasmine.SpyObj<BodegaService>;
  let page: BodegasPageComponent;
  const scope = signal<Alcance | null>(null);
  const activeBranch = signal<number | null>(null);

  const onlySecond: Alcance = {
    sucursales: { modo: 'LISTA', ids: [11] }, bodegas: { modo: 'SUCURSALES', ids: [] }, puntosVenta: { modo: 'SUCURSALES', ids: [] },
  };

  beforeEach(() => {
    scope.set(null);
    activeBranch.set(null);
    bodegas = jasmine.createSpyObj('BodegaService', ['listar', 'crear', 'actualizar']);
    bodegas.listar.and.returnValue(of([unassigned, assigned]));
    bodegas.crear.and.returnValue(of(assigned));
    bodegas.actualizar.and.returnValue(of(assigned));
    TestBed.configureTestingModule({
      imports: [BodegasPageComponent],
      providers: [
        provideRouter([]),
        { provide: BodegaService, useValue: bodegas },
        { provide: EstructuraEmpresaService, useValue: { list: () => of(branches) } },
        { provide: EtiquetaService, useValue: {} },
        { provide: SessionService, useValue: { scope, branchId: activeBranch } },
        { provide: WarehouseCacheService, useValue: { loadBodegas: () => undefined } },
      ],
    });
    page = TestBed.createComponent(BodegasPageComponent).componentInstance;
    page.ngOnInit();
  });

  it('should show the branch of each warehouse without ids', () => {
    expect(page.rows().map(r => [r.sucursalLabel, r.sucursalCode]))
      .toEqual([['Casa matriz (sin asignar)', null], ['Sucursal 02', 'S002']]);
  });

  it('should ask the server for the chosen branch', () => {
    page.branchFilter.setValue(11);

    expect(bodegas.listar).toHaveBeenCalledWith(11);
  });

  it('should default a new warehouse to the head office', () => {
    page.abrirDialogo();
    page.form.patchValue({ codigo: 'N', nombre: 'Nueva' });
    page.guardar();

    expect(bodegas.crear.calls.mostRecent().args[0].sucursalId).toBe(10);
  });

  it('should preselect the only branch within the scope instead of the head office', () => {
    scope.set(onlySecond);
    page.abrirDialogo();

    expect(page.form.controls.sucursalId.value).toBe(11);
    expect(page.dialogBranchOptions().map(o => o.id)).toEqual([11]);
  });

  it('should offer only the active branch when there is one', () => {
    activeBranch.set(11);
    page.abrirDialogo();

    expect(page.form.controls.sucursalId.value).toBe(11);
    expect(page.dialogBranchOptions().map(o => o.id)).toEqual([11]);
  });

  it('should not create a warehouse without a branch', () => {
    page.abrirDialogo();
    page.form.patchValue({ codigo: 'N', nombre: 'Nueva', sucursalId: null });
    page.guardar();

    expect(bodegas.crear).not.toHaveBeenCalled();
  });

  it('should not assign a branch when an unrelated field of an unassigned warehouse changes', () => {
    page.abrirEdicion(unassigned);
    page.guardar();

    expect(bodegas.actualizar.calls.mostRecent().args[1].sucursalId).toBeUndefined();
  });

  it('should send the head office when it is chosen as the first assignment', () => {
    page.abrirEdicion(unassigned);
    page.form.controls.sucursalId.setValue(10);
    page.guardar();

    expect(bodegas.actualizar.calls.mostRecent().args[1].sucursalId).toBe(10);
  });

  it('should show the transfer conflict on the branch field', () => {
    const mensaje = 'No se puede cambiar la sucursal: es un traslado';
    bodegas.actualizar.and.returnValue(throwError(() => ({ status: 409, error: { codigoError: 'INV-SUC-002', mensaje } })));
    page.abrirEdicion(assigned);
    page.form.controls.sucursalId.setValue(10);
    page.guardar();

    expect(page.branchError()).toBe(mensaje);
    expect(page.saveError()).toBeNull();
  });

  const asked = (code: string) => {
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    TestBed.inject(ActivatedRoute).snapshot = { queryParamMap: convertToParamMap({ nuevaEn: code }) } as ActivatedRouteSnapshot;
    const opened = TestBed.createComponent(BodegasPageComponent).componentInstance;
    opened.ngOnInit();
    return opened;
  };

  it('should open a new warehouse with the branch asked for in the address', () => {
    const opened = asked('S002');

    expect(opened.dialogoVisible).toBeTrue();
    expect(opened.editingId()).toBeNull();
    expect(opened.form.controls.sucursalId.value).toBe(11);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { nuevaEn: null } }));
  });

  it('should ask to choose when the requested branch does not exist', () => {
    const opened = asked('S999');

    expect(opened.form.controls.sucursalId.value).toBeNull();
    expect(opened.branchError()).not.toBeNull();
  });

  it('should not open any dialog without the parameter', () => {
    expect(page.dialogoVisible).toBeFalse();
  });

  it('should link each located warehouse to OpenStreetMap', () => {
    bodegas.listar.and.returnValue(of([{ ...assigned, latitud: 13.7, longitud: -89.2 }, unassigned]));
    page.cargar();

    const [located, unlocated] = page.rows();
    expect(located.mapUrl).toBe('https://www.openstreetmap.org/?mlat=13.7&mlon=-89.2#map=17/13.7/-89.2');
    expect(unlocated.mapUrl).toBeNull();

    page.openPreview(located);
    expect(page.preview()?.directionsUrl).toBe('https://www.openstreetmap.org/directions?to=13.7%2C-89.2');
    expect(page.previewTitle()).toBe('Ubicación de BS · Secundaria');
  });

  it('should ask for both coordinates or none', () => {
    page.abrirDialogo();
    page.form.patchValue({ codigo: 'N', nombre: 'Nueva' });
    page.form.controls.latitud.setValue(13.7);
    page.guardar();

    expect(page.form.controls.longitud.hasError('coordinatePair')).toBeTrue();
    expect(bodegas.crear).not.toHaveBeenCalled();

    page.form.controls.longitud.setValue(-89.2);
    page.guardar();

    expect(bodegas.crear.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ latitud: 13.7, longitud: -89.2 }));
  });

  it('should accept clearing both coordinates of a new warehouse', () => {
    page.abrirDialogo();
    page.form.patchValue({ latitud: 1, longitud: 2 });
    page.form.patchValue({ latitud: null, longitud: null });

    expect(page.form.controls.latitud.valid).toBeTrue();
    expect(page.form.controls.longitud.valid).toBeTrue();
  });

  it('should empty the stored coordinates and contact the user removed', () => {
    page.abrirEdicion({ ...assigned, latitud: 13.7, longitud: -89.2, telefono: '2222-1111', ciudad: 'San Salvador' });
    page.form.patchValue({ latitud: null, longitud: null, telefono: '' });
    page.guardar();

    expect(bodegas.actualizar.calls.mostRecent().args[1].limpiar).toEqual(['latitud', 'longitud', 'telefono']);
  });

  it('should not ask to empty what was never stored', () => {
    page.abrirEdicion(assigned);
    page.guardar();

    expect(bodegas.actualizar.calls.mostRecent().args[1].limpiar).toBeUndefined();
  });

  it('should build the form map only while the dialog is open', () => {
    expect(page.formOpen()).toBeFalse();

    page.abrirEdicion(assigned);
    expect(page.formOpen()).toBeTrue();

    page.resetDialog();
    expect(page.formOpen()).toBeFalse();
  });
});
