import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';
import ExodiaPreset from '../../../../theme/exodia-preset';
import { CambioUnidadResponse, SimulacionCambioResponse } from '@core/models';
import { CambioUnidadService, ProductoService, SessionService, UnidadService } from '@core/services';
import { VentaService } from '@core/services/venta.service';
import { CambioUnidadPageComponent } from './cambio-unidad-page.component';

const unit = (id: number, codigo: string, magnitud: string, factorReferencia: number, decimales = 4) =>
  ({ id, codigo, nombre: codigo, abreviatura: codigo.toLowerCase(), magnitud, factorReferencia, decimales, activo: true });

const UNITS = [unit(3, 'KG', 'MASA', 1), unit(9, 'LB', 'MASA', 0.45359237), unit(1, 'UND', 'CONTEO', 1, 0)];

const SIMULATION: SimulacionCambioResponse = {
  productoId: 2, unidadAnteriorId: 3, unidadAnterior: 'Kilogramo', unidadNuevaId: 9, unidadNueva: 'Libra',
  factor: 2.204622621849, bloqueos: [],
  participantes: [{
    participante: 'inventario',
    resumen: {
      contenedores: [{ contenedorId: 5, codigoBarras: 'INV00000005', cantidadAntes: 23, cantidadDespues: 50.7063 }],
      costoUnitarioAntes: 1.1, costoUnitarioDespues: 0.498952, valorTotalAntes: 25.3, valorTotalDespues: 25.3,
      maximosMinimos: [], etiquetas: ['INV00000005'],
    },
  }],
  presentaciones: [], presentacionAnterior: null,
  kits: [{ kitId: 8, sku: 'KIT-1', nombre: 'Kit', cantidadActual: 2, cantidadNueva: 4.4092 }],
  proveedores: [],
};

const change = (estado: CambioUnidadResponse['estado'], extra: Partial<CambioUnidadResponse> = {}): CambioUnidadResponse => ({
  id: 'c-1', productoId: 2, estado, unidadAnteriorId: 3, unidadNuevaId: 9, factor: 2.204622621849, bloqueos: [],
  pasos: [{ participante: 'inventario', orden: 1, estado: 'APLICADO' }],
  reanudable: estado !== 'COMPLETADO' && estado !== 'CANCELADO', cancelable: false, pendienteLiberar: false,
  creadoEn: '2026-12-27T10:00:00Z', ...extra,
});

describe('CambioUnidadPageComponent', () => {
  let changes: jasmine.SpyObj<CambioUnidadService>;
  let modules: string[];
  let fixture: ComponentFixture<CambioUnidadPageComponent>;
  let page: CambioUnidadPageComponent;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const create = () => {
    fixture = TestBed.createComponent(CambioUnidadPageComponent);
    page = fixture.componentInstance;
    settle();
  };
  const settle = () => { fixture.detectChanges(); tick(); fixture.detectChanges(); };
  const preview = (unitId = 9) => {
    page.targetForm.controls.unidadNuevaId.setValue(unitId);
    settle();
    page.simulate();
    settle();
  };
  const fillUntilConfirm = () => {
    preview();
    page.step.set(3);
    settle();
    page.review();
    page.confirmForm.controls.sku.setValue('clav-2 ');
    settle();
  };

  beforeEach(() => {
    modules = ['catalogo', 'inventario', 'ventas', 'compras'];
    changes = jasmine.createSpyObj<CambioUnidadService>('CambioUnidadService',
      ['simular', 'crear', 'delProducto', 'obtener', 'reanudar', 'cancelar', 'numeroInventario']);
    changes.delProducto.and.returnValue(of([]));
    changes.simular.and.returnValue(of(SIMULATION));
    changes.numeroInventario.and.returnValue(of('CU-000001'));
    TestBed.configureTestingModule({
      imports: [CambioUnidadPageComponent],
      providers: [
        provideRouter([]),
        providePrimeNG({ theme: { preset: ExodiaPreset } }),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '2' }), queryParamMap: convertToParamMap({}) } } },
        { provide: CambioUnidadService, useValue: changes },
        { provide: ProductoService, useValue: { obtenerPorId: () => of({ id: 2, sku: 'CLAV-2', nombre: 'Clavos', unidadBaseId: 3, version: 4, tipo: 'SIMPLE' }) } },
        { provide: UnidadService, useValue: { listar: () => of(UNITS) } },
        { provide: VentaService, useValue: { precios: () => of({ contenido: [{ unidadId: 3, precio: 2.1, incluyeIva: false, vigenteDesde: '2020-01-01', vigenteHasta: null }] }) } },
        { provide: SessionService, useValue: { isAdmin: () => true, can: (m: string) => modules.includes(m), companyId: () => 1 } },
      ],
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });

  it('should explain the missing permission', fakeAsync(() => {
    modules = ['catalogo', 'inventario'];
    create();
    expect(text()).toContain('No tienes permiso');
  }));

  it('should show the automatic factor between universal units and not send it', fakeAsync(() => {
    create();
    preview();
    expect(page.automaticPhrase()).toBe('1 kg = 2.204622621849 lb');
    expect(changes.simular).toHaveBeenCalledWith(2, { unidadNuevaId: 9 });
    expect(page.step()).toBe(2);
    expect(text()).toContain('50.7063 lb');
    expect(text()).toContain('INV00000005');
  }));

  it('should require the factor between different magnitudes', fakeAsync(() => {
    create();
    page.targetForm.controls.unidadNuevaId.setValue(1);
    settle();
    expect(page.needsFactor()).toBeTrue();
    page.simulate();
    expect(changes.simular).not.toHaveBeenCalled();
    page.targetForm.controls.factor.setValue(100);
    page.simulate();
    expect(changes.simular).toHaveBeenCalledWith(2, { unidadNuevaId: 1, factor: 100 });
  }));

  it('should not let the user continue while there are blockers', fakeAsync(() => {
    changes.simular.and.returnValue(of({
      ...SIMULATION,
      bloqueos: [{ servicio: 'ventas', codigo: 'VENTA_CONFIRMADA', referencia: 'VE-000010', mensaje: 'Sin despachar' }],
    }));
    create();
    preview();
    const button = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(b => b.textContent?.includes('Continuar'));
    expect(button?.disabled).toBeTrue();
    expect(text()).toContain('Abrir VE-000010');
  }));

  it('should suggest the equivalent price and send what was captured', fakeAsync(() => {
    changes.crear.and.returnValue(of(change('COMPLETADO', {
      pasos: [{ participante: 'inventario', orden: 1, estado: 'FINALIZADO', resumen: SIMULATION.participantes[0].resumen }],
    })));
    create();
    preview();
    page.step.set(3);
    settle();
    expect(page.suggestion()).toBe(0.952544);
    page.useSuggestion();
    page.detailForm.controls.kits.controls['8'].setValue(4);
    page.review();
    page.confirmForm.controls.sku.setValue('CLAV-2');
    settle();
    page.confirm();
    settle();
    expect(changes.crear).toHaveBeenCalledWith(2, {
      unidadNuevaId: 9, versionProducto: 4, confirmacionSku: 'CLAV-2',
      preciosNuevos: [{ precio: 0.952544, incluyeIva: false, vigenteDesde: jasmine.stringMatching(/^\d{4}-\d\d-\d\d$/) as never }],
      cantidadesKit: [{ kitId: 8, cantidad: 4 }],
    }, jasmine.any(String));
    expect(page.step()).toBe(5);
    expect(text()).toContain('CU-000001');
    expect(text()).toContain('Etiquetas por reimprimir');
  }));

  it('should not confirm with another SKU', fakeAsync(() => {
    create();
    preview();
    page.review();
    page.confirmForm.controls.sku.setValue('CLAV-3');
    settle();
    page.confirm();
    expect(changes.crear).not.toHaveBeenCalled();
  }));

  it('should show the change card that comes with an error', fakeAsync(() => {
    changes.crear.and.returnValue(throwError(() => ({
      status: 503, error: { mensaje: 'Ventas no responde', datos: change('APLICANDO_DOCUMENTOS') },
    })));
    create();
    fillUntilConfirm();
    page.confirm();
    settle();
    expect(page.step()).toBe(5);
    expect(text()).toContain('Reanudar');
    expect(text()).not.toContain('Cancelar cambio');
  }));

  it('should look for the change when the answer is lost, and keep the key to retry', fakeAsync(() => {
    changes.crear.and.returnValue(throwError(() => ({ status: 0, userMessage: 'Sin conexión' })));
    create();
    fillUntilConfirm();
    page.confirm();
    page.confirm();
    settle();
    expect(page.step()).toBe(4);
    expect(changes.crear.calls.argsFor(0)[2]).toBe(changes.crear.calls.argsFor(1)[2]);
    changes.delProducto.and.returnValue(of([change('PREPARANDO')]));
    page.confirm();
    settle();
    expect(page.step()).toBe(5);
  }));

  it('should return to the preview with the blockers found when creating', fakeAsync(() => {
    changes.crear.and.returnValue(throwError(() => ({
      status: 409,
      error: { mensaje: 'Con bloqueos', datos: { bloqueos: [{ servicio: 'catalogo', codigo: 'CAMBIO_ACTIVO', referencia: 'CLAV-2', mensaje: 'Ya hay uno abierto' }] } },
    })));
    create();
    fillUntilConfirm();
    page.confirm();
    settle();
    expect(page.step()).toBe(2);
    expect(text()).toContain('Ya hay uno abierto');
  }));

  it('should open the unfinished change and resume it', fakeAsync(() => {
    changes.delProducto.and.returnValue(of([change('INVENTARIO_APLICADO')]));
    changes.reanudar.and.returnValue(of(change('COMPLETADO')));
    create();
    expect(page.step()).toBe(5);
    page.resume();
    settle();
    expect(changes.reanudar).toHaveBeenCalledWith('c-1');
    expect(text()).toContain('La unidad base se cambió en todos los servicios.');
  }));
});
