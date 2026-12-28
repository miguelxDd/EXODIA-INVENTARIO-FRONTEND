import { TestBed } from '@angular/core/testing';
import { GeoPoint } from '@core/utils/geo';
import { MAP_TILE_URL, MapEngine, MapHandle } from './map-engine';

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

describe('MapEngine', () => {
  let element: HTMLElement;
  let handle: MapHandle;
  let picked: GeoPoint[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: MAP_TILE_URL, useValue: PIXEL }] });
    spyOn<any>(TestBed.inject(MapEngine), 'loadStyles').and.callFake(() => Promise.resolve());
    element = document.createElement('div');
    element.style.cssText = 'width:400px;height:300px';
    document.body.appendChild(element);
    picked = [];
  });

  afterEach(() => {
    handle.destroy();
    element.remove();
  });

  const create = async (editable: boolean) => handle = await TestBed.inject(MapEngine)
    .create(element, { editable, onPick: point => picked.push(point), onTiles: () => undefined });

  const click = () => {
    const box = element.getBoundingClientRect();
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: box.left + 200, clientY: box.top + 150 }));
  };

  it('should start on El Salvador with the OpenStreetMap attribution', async () => {
    await create(true);

    expect(handle.center().lat).toBeCloseTo(13.794, 2);
    expect(handle.center().lng).toBeCloseTo(-88.896, 2);
    expect(element.textContent).toContain('© OpenStreetMap contributors');
  });

  it('should pick the clicked point when editable', async () => {
    await create(true);

    click();

    expect(picked.length).toBe(1);
  });

  it('should ignore clicks when read only', async () => {
    await create(false);

    click();

    expect(picked).toEqual([]);
  });

  it('should centre on a point and remove its marker when there is none', async () => {
    await create(false);

    handle.show({ lat: 13.7, lng: -89.2 });
    expect(handle.center().lat).toBeCloseTo(13.7, 3);
    expect(element.querySelector('.leaflet-marker-icon')).not.toBeNull();

    handle.show(null);
    expect(element.querySelector('.leaflet-marker-icon')).toBeNull();
  });
});
