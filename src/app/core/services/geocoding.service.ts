import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, map, of, switchMap, tap, timer } from 'rxjs';
import { GeoPoint, roundCoordinate, toGeoPoint } from '@core/utils/geo';
import { BACKGROUND_REQUEST } from '@core/utils/http-context';

export interface PlaceResult extends GeoPoint {
  id: number;
  name: string;
}

interface NominatimPlace {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
// Nominatim usage policy: at most one request per second and no autocomplete.
const MIN_INTERVAL_MS = 1000;
const RESULT_LIMIT = 5;

@Injectable({ providedIn: 'root' })
export class GeocodingService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, PlaceResult[]>();
  private nextSlot = 0;

  search(text: string): Observable<PlaceResult[]> {
    const query = text.trim().replace(/\s+/g, ' ');
    if (!query) return of([]);
    return defer(() => {
      const cached = this.cache.get(query.toLowerCase());
      if (cached) return of(cached);
      const now = Date.now();
      const wait = Math.max(0, this.nextSlot - now);
      this.nextSlot = now + wait + MIN_INTERVAL_MS;
      return (wait ? timer(wait) : of(0)).pipe(switchMap(() => this.request(query)));
    });
  }

  private request(query: string): Observable<PlaceResult[]> {
    const params = new HttpParams({ fromObject: { format: 'jsonv2', q: query, countrycodes: 'sv', limit: RESULT_LIMIT } });
    // A failure here is shown next to the search box, not as a support notice of the ERP.
    const context = new HttpContext().set(BACKGROUND_REQUEST, true);
    return this.http.get<NominatimPlace[]>(SEARCH_URL, { params, context }).pipe(
      map(places => places.flatMap(place => {
        const point = toGeoPoint(Number(place.lat), Number(place.lon));
        return point
          ? [{ id: place.place_id, name: place.display_name, lat: roundCoordinate(point.lat), lng: roundCoordinate(point.lng) }]
          : [];
      })),
      tap(results => this.cache.set(query.toLowerCase(), results)),
    );
  }
}
