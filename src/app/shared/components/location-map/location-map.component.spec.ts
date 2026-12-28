import { TestBed } from '@angular/core/testing';
import { GeoPoint } from '@core/utils/geo';
import { LocationMapComponent } from './location-map.component';
import { MapEngine, MapHandle, MapOptions } from './map-engine';

describe('LocationMapComponent', () => {
  let handle: jasmine.SpyObj<MapHandle>;
  let options: MapOptions;
  let engine: jasmine.SpyObj<MapEngine>;

  beforeEach(() => {
    handle = jasmine.createSpyObj<MapHandle>('MapHandle', ['show', 'center', 'resize', 'destroy']);
    engine = jasmine.createSpyObj<MapEngine>('MapEngine', ['create']);
    engine.create.and.callFake(async (_element, received) => {
      options = received;
      return handle;
    });
    TestBed.configureTestingModule({ providers: [{ provide: MapEngine, useValue: engine }] });
  });

  async function render() {
    const fixture = TestBed.createComponent(LocationMapComponent);
    fixture.componentRef.setInput('label', 'Mapa');
    fixture.componentRef.setInput('editable', true);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('should show the marker only when both coordinates are valid', async () => {
    const fixture = await render();
    expect(handle.show).toHaveBeenCalledWith(null);

    fixture.componentRef.setInput('latitude', 13.7);
    fixture.componentRef.setInput('longitude', -89.2);
    fixture.detectChanges();

    expect(handle.show).toHaveBeenCalledWith({ lat: 13.7, lng: -89.2 });
  });

  it('should report the point picked on the map', async () => {
    const fixture = await render();
    const picked: GeoPoint[] = [];
    fixture.componentInstance.picked.subscribe(point => picked.push(point));

    options.onPick({ lat: 1, lng: 2 });

    expect(picked).toEqual([{ lat: 1, lng: 2 }]);
  });

  it('should warn when the tiles cannot be loaded', async () => {
    const fixture = await render();

    options.onTiles(false);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No se pudo cargar el mapa');
  });

  it('should offer a retry when the map engine fails', async () => {
    engine.create.and.callFake(() => Promise.reject(new Error('offline')));

    const fixture = await render();

    expect(fixture.nativeElement.textContent).toContain('El mapa no está disponible');
    expect(fixture.nativeElement.textContent).toContain('Reintentar');
  });

  it('should release the map when it is closed', async () => {
    const fixture = await render();

    fixture.destroy();

    expect(handle.destroy).toHaveBeenCalled();
  });
});
