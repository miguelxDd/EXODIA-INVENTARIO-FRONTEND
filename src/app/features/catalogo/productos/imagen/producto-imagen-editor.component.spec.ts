import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Subject, throwError } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ProductoImagenService, SubidaImagen } from '@core/services';
import { imageFile } from './imagen.testing';
import { ProductoImagenEditorComponent } from './producto-imagen-editor.component';

describe('ProductoImagenEditorComponent', () => {
  const image = { miniatura: '/s', mediana: '/m', grande: '/l', ancho: 1, alto: 1, bytes: 1 };
  let uploads: jasmine.SpyObj<ProductoImagenService>;
  let confirm: ConfirmationService;

  beforeEach(() => {
    uploads = jasmine.createSpyObj<ProductoImagenService>('ProductoImagenService', ['subir']);
    confirm = new ConfirmationService();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), MessageService,
        { provide: ConfirmationService, useValue: confirm },
        { provide: ProductoImagenService, useValue: uploads },
      ],
    });
  });

  function create(id: number | null, current: typeof image | null = null) {
    const fixture = TestBed.createComponent(ProductoImagenEditorComponent);
    fixture.componentRef.setInput('productId', id);
    fixture.componentRef.setInput('image', current);
    fixture.componentRef.setInput('label', 'CLAV-2 · Clavos');
    fixture.detectChanges();
    return { fixture, editor: fixture.componentInstance, text: () => (fixture.nativeElement as HTMLElement).textContent! };
  }

  it('should preview a valid file and upload it showing progress', async () => {
    const events = new Subject<SubidaImagen>();
    uploads.subir.and.returnValue(events);
    const { fixture, editor, text } = create(5);
    let changed = 0;
    editor.changed.subscribe(() => changed++);

    await editor.choose(await imageFile(10, 10));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img.preview')).not.toBeNull();
    expect(uploads.subir).not.toHaveBeenCalled();

    editor.upload(5);
    events.next({ progreso: 40 });
    fixture.detectChanges();
    expect(text()).toContain(CATALOGO_UI.IMAGE.UPLOADING(40));

    events.next({ progreso: 100, imagen: image });
    events.complete();
    expect(editor.current()).toEqual(image);
    expect(editor.hasPending()).toBeFalse();
    expect(changed).toBe(1);
  });

  it('should explain an invalid file without uploading', async () => {
    const { fixture, editor, text } = create(5);

    await editor.choose(new File(['a'], 'a.heic', { type: 'image/heic' }));
    fixture.detectChanges();

    expect(text()).toContain(CATALOGO_UI.IMAGE.BAD_TYPE);
    expect(editor.hasPending()).toBeFalse();
  });

  it('should keep the pending image and translate a server rejection', async () => {
    uploads.subir.and.returnValue(throwError(() => ({ status: 413 })));
    const { editor } = create(null);
    await editor.choose(await imageFile(10, 10));
    let sent: boolean | undefined;

    editor.send(9).subscribe(result => sent = result);

    expect(sent).toBeFalse();
    expect(editor.error()).toBe(CATALOGO_UI.IMAGE.SERVER_TOO_BIG);
    expect(editor.hasPending()).toBeTrue();
  });

  it('should report success at once when there is nothing to send', () => {
    const { editor } = create(null);
    let sent: boolean | undefined;

    editor.send(9).subscribe(result => sent = result);

    expect(sent).toBeTrue();
    expect(uploads.subir).not.toHaveBeenCalled();
  });

  it('should ask before removing and then delete the image', () => {
    const ask = spyOn(confirm, 'confirm').and.callFake(options => { options.accept!(); return confirm; });
    const { editor } = create(5, image);

    editor.confirmRemove();
    const request = TestBed.inject(HttpTestingController).expectOne(r => r.method === 'DELETE');
    expect(request.request.url).toContain('/api/v1/productos/5/imagen');
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(ask).toHaveBeenCalled();
    expect(editor.current()).toBeNull();
  });
});
