import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Factura } from '@core/models';
import { FacturaProveedorService } from '@core/services';
import { FacturaAceptarDialogComponent } from './factura-aceptar-dialog.component';
import { FacturaVerificacionDialogComponent, MAX_ATTACHMENT } from './factura-verificacion-dialog.component';

const invoice = { id: 3, version: 2, numero: 'FP-000003' } as Factura;

describe('FacturaVerificacionDialogComponent', () => {
  function create(verificarFiscal: jasmine.Spy) {
    TestBed.configureTestingModule({
      imports: [FacturaVerificacionDialogComponent],
      providers: [{ provide: FacturaProveedorService, useValue: { verificarFiscal } }],
    });
    TestBed.overrideComponent(FacturaVerificacionDialogComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(FacturaVerificacionDialogComponent);
    fixture.componentRef.setInput('invoice', invoice);
    return fixture.componentInstance;
  }
  const attach = (name: string, size: number) => new File([new Uint8Array(size)], name);

  it('refuses other formats and files over 2 MB', () => {
    const control = create(jasmine.createSpy()).form.controls.adjunto;
    control.setValue(attach('virus.exe', 10));
    expect(control.hasError('type')).toBeTrue();
    control.setValue(attach('acuse.pdf', MAX_ATTACHMENT + 1));
    expect(control.hasError('size')).toBeTrue();
    control.setValue(attach('acuse.JSON', 10));
    expect(control.valid).toBeTrue();
  });

  it('sends the reviewed version and no attachment when there is none', () => {
    const verificar = jasmine.createSpy('verificarFiscal').and.returnValue(of(invoice));
    const component = create(verificar);
    component.form.patchValue({ resultado: 'VERIFICADO', nota: ' Revisado en el portal ' });
    component.submit();
    expect(verificar).toHaveBeenCalledWith(3, { version: 2, resultado: 'VERIFICADO', nota: 'Revisado en el portal' });
  });

  it('puts a wrong receiver under the result and reports a stale invoice to the page', () => {
    const rejected = (codigoError: string, mensaje: string) => throwError(() => new HttpErrorResponse({
      status: 409, error: { codigoError, mensaje },
    }));
    const verificar = jasmine.createSpy('verificarFiscal').and.returnValue(rejected('COM-FAC-016', 'Receptor incorrecto'));
    const component = create(verificar);
    const stale = jasmine.createSpy('stale');
    component.stale.subscribe(stale);
    component.form.patchValue({ resultado: 'VERIFICADO', nota: 'Revisado' });
    component.submit();
    expect(component.resultError()).toContain('Receptor incorrecto');
    expect(component.error()).toBeNull();
    verificar.and.returnValue(rejected('COM-409', 'Versión desactualizada'));
    component.submit();
    expect(stale).toHaveBeenCalled();
  });
});

describe('FacturaAceptarDialogComponent', () => {
  function create(quantity: boolean) {
    TestBed.configureTestingModule({ imports: [FacturaAceptarDialogComponent] });
    TestBed.overrideComponent(FacturaAceptarDialogComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(FacturaAceptarDialogComponent);
    fixture.componentRef.setInput('quantity', quantity);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const sent = jasmine.createSpy('confirmed');
    fixture.componentInstance.confirmed.subscribe(sent);
    return { component: fixture.componentInstance, sent };
  }

  it('asks for the explicit authorization only when more units are charged', () => {
    const { component, sent } = create(true);
    component.form.controls.comentario.setValue('Llegó de más');
    component.submit();
    expect(sent).not.toHaveBeenCalled();
    component.form.controls.autoriza.setValue(true);
    component.submit();
    expect(sent).toHaveBeenCalledWith({ comentario: 'Llegó de más', autorizaCantidad: true });
  });

  it('sends only the comment for any other difference', () => {
    const { component, sent } = create(false);
    component.form.controls.comentario.setValue('Precio nuevo');
    component.submit();
    expect(sent).toHaveBeenCalledWith({ comentario: 'Precio nuevo' });
  });
});
