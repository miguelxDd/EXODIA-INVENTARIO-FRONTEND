import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { GeocodingService } from '@core/services/geocoding.service';
import { MapEngine, MapHandle, MapOptions } from '@shared/components/location-map/map-engine';
import { WarehouseLocationComponent } from './warehouse-location.component';

describe('WarehouseLocationComponent', () => {
  const found = { id: 7, name: 'San Salvador, El Salvador', lat: 13.7, lng: -89.2 };
  let geocoding: jasmine.SpyObj<GeocodingService>;
  let handle: jasmine.SpyObj<MapHandle>;
  let options: MapOptions;

  beforeEach(() => {
    geocoding = jasmine.createSpyObj<GeocodingService>('GeocodingService', ['search']);
    geocoding.search.and.returnValue(of([found]));
    handle = jasmine.createSpyObj<MapHandle>('MapHandle', ['show', 'center', 'resize', 'destroy']);
    handle.center.and.returnValue({ lat: 14, lng: -88 });
    TestBed.configureTestingModule({
      providers: [
        { provide: GeocodingService, useValue: geocoding },
        { provide: MapEngine, useValue: { create: async (_: HTMLElement, received: MapOptions) => { options = received; return handle; } } },
      ],
    });
  });

  async function render(address = '', saved = false) {
    const latitude = new FormControl<number | null>(null);
    const longitude = new FormControl<number | null>(null);
    const addressControl = new FormControl(address, { nonNullable: true });
    const fixture = TestBed.createComponent(WarehouseLocationComponent);
    fixture.componentRef.setInput('latitude', latitude);
    fixture.componentRef.setInput('longitude', longitude);
    fixture.componentRef.setInput('address', addressControl);
    fixture.componentRef.setInput('saved', saved);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    return { fixture, component: fixture.componentInstance, latitude, longitude, address: addressControl };
  }

  it('should not search while the user types', async () => {
    const { component } = await render();

    component.query.setValue('San Salv');

    expect(geocoding.search).not.toHaveBeenCalled();
  });

  it('should search on Enter without submitting the form', async () => {
    const { component, fixture } = await render();
    component.query.setValue('San Salvador');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });

    fixture.nativeElement.querySelector('input').dispatchEvent(enter);

    expect(geocoding.search).toHaveBeenCalledOnceWith('San Salvador');
    expect(enter.defaultPrevented).toBeTrue();
  });

  it('should move the marker to the chosen result and only offer its address', async () => {
    const { component, latitude, longitude, address } = await render('Calle anterior');

    component.choose(found);

    expect([latitude.value, longitude.value]).toEqual([13.7, -89.2]);
    expect(address.value).toBe('Calle anterior');
    expect(component.offerLabel()).toBe('Reemplazar la dirección actual');

    component.useAddress();

    expect(address.value).toBe(found.name);
    expect(component.offer()).toBeNull();
  });

  it('should follow the point picked on the map and typed coordinates', async () => {
    const { component, latitude, longitude } = await render();

    options.onPick({ lat: 13.5, lng: -89.1 });
    expect([latitude.value, longitude.value]).toEqual([13.5, -89.1]);

    latitude.setValue(13.6);
    expect(component.lat()).toBe(13.6);
  });

  it('should mark the centre of the map for keyboard users', async () => {
    const { component, latitude, longitude } = await render();

    component.markCenter();

    expect([latitude.value, longitude.value]).toEqual([14, -88]);
  });

  it('should explain a failed search', async () => {
    geocoding.search.and.returnValue(throwError(() => new Error('429')));
    const { component, fixture } = await render();
    component.query.setValue('x');

    component.search();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No se pudo buscar la dirección');
    expect(component.searching()).toBeFalse();
  });

  it('should fill the coordinates with the device location', async () => {
    spyOn(navigator.geolocation, 'getCurrentPosition').and.callFake(success =>
      success({ coords: { latitude: 13.123456789, longitude: -89.5 } } as GeolocationPosition));
    const { component, latitude } = await render();

    component.useDeviceLocation();

    expect(latitude.value).toBe(13.1234568);
  });

  it('should say that the permission was denied', async () => {
    spyOn(navigator.geolocation, 'getCurrentPosition').and.callFake((_, failure) =>
      failure!({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError));
    const { component } = await render();

    component.useDeviceLocation();

    expect(component.locationError()).toContain('no dio permiso');
  });

  it('should warn that stored coordinates cannot be removed', async () => {
    const { component } = await render('', true);

    expect(component.clearedSaved()).toBeTrue();
  });
});
