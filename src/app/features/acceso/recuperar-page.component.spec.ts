import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API } from '@core/constants/api.constants';
import { RECOVERY_UI } from '@core/constants/cuentas.constants';
import { RecuperarPageComponent } from './recuperar-page.component';

describe('RecuperarPageComponent', () => {
  it('should send the request without reloading and always answer the same', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(RecuperarPageComponent);
    fixture.detectChanges();
    fixture.componentInstance.identifier.setValue('ana');
    const event = new Event('submit', { cancelable: true });
    (fixture.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBeTrue();

    const request = TestBed.inject(HttpTestingController).expectOne(API.BASE_URL + '/api/v1/accesos/recuperacion');
    expect(request.request.body).toEqual({ identificador: 'ana' });
    request.flush({ exito: true }, { status: 202, statusText: 'x' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(RECOVERY_UI.REQUEST_SENT);
  });
});
