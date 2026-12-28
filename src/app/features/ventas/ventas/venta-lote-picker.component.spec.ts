import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { LoteDisponible } from '@core/models';
import { VentaService } from '@core/services';
import { VentaLotePickerComponent } from './venta-lote-picker.component';

const lot = (contenedorId: number, numeroLote: string, disponible: number): LoteDisponible =>
  ({ contenedorId, numeroLote, disponible, codigoContenedor: `EP1-C${contenedorId}`, fechaVencimiento: '2027-12-31' });

describe('VentaLotePickerComponent', () => {
  function create(lots: LoteDisponible[] | null, inputs: Record<string, unknown> = {}) {
    TestBed.configureTestingModule({
      providers: [{ provide: VentaService, useValue: { lotes: () => lots ? of(lots) : throwError(() => new Error()) } }],
    });
    TestBed.overrideComponent(VentaLotePickerComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(VentaLotePickerComponent);
    Object.entries({ inputId: 'x', productoId: 1, bodegaId: 1, ...inputs })
      .forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('offers automatic, each container and the whole lot only when it spans several', () => {
    const picker = create([lot(1, 'A', 5), lot(2, 'A', 3), lot(3, 'B', 1)]);
    expect(picker.options().map(o => o.key)).toEqual(['auto', 'lA', 'c1', 'c2', 'c3']);
    expect(picker.options()[1].disponible).toBe(8);
    expect(picker.selected().key).toBe('auto');
  });

  it('keeps a saved choice that is no longer available and says so', () => {
    const picker = create([lot(1, 'A', 5)], { numeroLote: 'Z', contenedorId: 9, contenedorCodigo: 'EP1-C9' });
    expect(picker.missing()).toBeTrue();
    expect(picker.selected().title).toContain('EP1-C9');
  });

  it('warns when the line asks for more than the chosen container holds', () => {
    const picker = create([lot(1, 'A', 5)], { contenedorId: 1, numeroLote: 'A', cantidadBase: 6 });
    expect(picker.shortage()).toContain('5');
  });

  it('reports the failure without losing the automatic option', () => {
    const picker = create(null);
    expect(picker.failed()).toBeTrue();
    expect(picker.options().map(o => o.key)).toEqual(['auto']);
  });
});
