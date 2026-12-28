import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { GeocodingService, PlaceResult } from './geocoding.service';

describe('GeocodingService', () => {
  let service: GeocodingService;
  let http: HttpTestingController;
  const isSearch = (query: string) => (r: { url: string; params: { get: (k: string) => string | null } }) =>
    r.url === 'https://nominatim.openstreetmap.org/search' && r.params.get('q') === query;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GeocodingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should search places of El Salvador without extra headers', () => {
    let results: PlaceResult[] = [];
    service.search('  San   Salvador ').subscribe(r => results = r);

    const request = http.expectOne(isSearch('San Salvador'));
    expect(request.request.params.get('countrycodes')).toBe('sv');
    expect(request.request.params.get('format')).toBe('jsonv2');
    expect(request.request.params.get('limit')).toBe('5');
    expect(request.request.headers.keys()).toEqual([]);
    request.flush([{ place_id: 7, display_name: 'San Salvador', lat: '13.698939123', lon: '-89.191424' }]);

    expect(results).toEqual([{ id: 7, name: 'San Salvador', lat: 13.6989391, lng: -89.191424 }]);
  });

  it('should not call the server for an empty text', () => {
    let results: PlaceResult[] | undefined;
    service.search('   ').subscribe(r => results = r);

    expect(results).toEqual([]);
  });

  it('should leave one second between two searches', fakeAsync(() => {
    service.search('a').subscribe();
    http.expectOne(isSearch('a')).flush([]);
    service.search('b').subscribe();

    tick(900);
    http.expectNone(isSearch('b'));
    tick(100);
    http.expectOne(isSearch('b')).flush([]);
  }));

  it('should answer a repeated search from memory', () => {
    service.search('Santa Ana').subscribe();
    http.expectOne(isSearch('Santa Ana')).flush([]);
    let repeated: PlaceResult[] | undefined;

    service.search('santa ana').subscribe(r => repeated = r);

    expect(repeated).toEqual([]);
  });
});
