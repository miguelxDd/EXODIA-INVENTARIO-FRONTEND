import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ProductoResponse } from '@core/models';
import { CatalogoMhService, ProductoImagenService, ProductoService, SessionService, UnidadService } from '@core/services';
import { imageFile } from './imagen/imagen.testing';
import { ProductoImagenEditorComponent } from './imagen/producto-imagen-editor.component';
import { ProductosPageComponent } from './productos-page.component';
import { By } from '@angular/platform-browser';

describe('ProductosPageComponent images', () => {
  const product = {
    id: 9, sku: 'CLAV-2', nombre: 'Clavos', unidadBaseId: 1, manejaLote: false, manejaVencimiento: false,
    tratamientoIva: 'GRAVADO', codigoBarras: null, activo: true, version: 0, imagen: null,
  } as ProductoResponse;
  let productos: jasmine.SpyObj<ProductoService>;
  let uploads: jasmine.SpyObj<ProductoImagenService>;
  let admin = true;

  beforeEach(() => {
    admin = true;
    productos = jasmine.createSpyObj<ProductoService>('ProductoService', ['listar', 'crear']);
    productos.listar.and.returnValue(of({ contenido: [product], pagina: 0, tamano: 20, total: 1 }));
    productos.crear.and.returnValue(of(product));
    uploads = jasmine.createSpyObj<ProductoImagenService>('ProductoImagenService', ['subir']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations(),
        { provide: ProductoService, useValue: productos },
        { provide: ProductoImagenService, useValue: uploads },
        { provide: UnidadService, useValue: { listar: () => of([{ id: 1, codigo: 'U', nombre: 'Unidad' }]) } },
        { provide: CatalogoMhService, useValue: { unidades: () => of({ catalogo: [], equivalencias: [] }) } },
        { provide: SessionService, useValue: { isAdmin: () => admin, can: () => true } },
      ],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(ProductosPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('should keep the saved product open when the image upload fails', async () => {
    uploads.subir.and.returnValue(throwError(() => ({ status: 415 })));
    const fixture = create();
    const page = fixture.componentInstance;
    page.openCreate();
    fixture.detectChanges();
    const editor: ProductoImagenEditorComponent =
      fixture.debugElement.query(By.directive(ProductoImagenEditorComponent)).componentInstance;
    await editor.choose(await imageFile(10, 10));
    page.form.patchValue({ sku: 'CLAV-2', nombre: 'Clavos', unidadBaseId: 1 });

    page.save();
    fixture.detectChanges();

    expect(uploads.subir).toHaveBeenCalledOnceWith(9, jasmine.any(Blob), 'foto');
    expect(page.dialogVisible()).toBeTrue();
    expect(page.editing()?.id).toBe(9);
    expect(page.saveError()).toBe(CATALOGO_UI.IMAGE.SAVED_WITHOUT_IMAGE);
  });

  it('should save without image and close', () => {
    const page = create().componentInstance;
    page.openCreate();
    page.form.patchValue({ sku: 'CLAV-2', nombre: 'Clavos', unidadBaseId: 1 });

    page.save();

    expect(uploads.subir).not.toHaveBeenCalled();
    expect(page.dialogVisible()).toBeFalse();
  });

  it('should offer only read actions to non administrators', () => {
    admin = false;
    const page = create().componentInstance;

    expect(page.actionsFor(product).map(a => a.label))
      .toEqual([CATALOGO_UI.PRODUCTS.RELATIONS.ACTION, CATALOGO_UI.PRODUCTS.LABEL.ACTION]);
  });
});
