import { DOCUMENT } from '@angular/common';
import { InjectionToken, Injectable, inject } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { MAP_UI } from '@core/constants/map.constants';
import { GeoPoint, roundCoordinate } from '@core/utils/geo';

export const MAP_TILE_URL = new InjectionToken<string>('MAP_TILE_URL', {
  providedIn: 'root',
  factory: () => 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
});

const EL_SALVADOR: GeoPoint = { lat: 13.794, lng: -88.896 };
const COUNTRY_ZOOM = 8;
const PLACE_ZOOM = 16;
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';

export interface MapOptions {
  editable: boolean;
  onPick: (point: GeoPoint) => void;
  onTiles: (ok: boolean) => void;
}

export interface MapHandle {
  show(point: GeoPoint | null): void;
  center(): GeoPoint;
  resize(): void;
  destroy(): void;
}

@Injectable({ providedIn: 'root' })
export class MapEngine {
  private readonly document = inject(DOCUMENT);
  private readonly tileUrl = inject(MAP_TILE_URL);
  private styles?: Promise<void>;

  async create(element: HTMLElement, options: MapOptions): Promise<MapHandle> {
    const [module] = await Promise.all([import('leaflet'), this.loadStyles()]);
    const L = ((module as { default?: typeof Leaflet }).default ?? module) as typeof Leaflet;
    return this.build(L, element, options);
  }

  private build(L: typeof Leaflet, element: HTMLElement, options: MapOptions): MapHandle {
    const map = L.map(element, { zoomControl: false, scrollWheelZoom: false, attributionControl: false })
      .setView([EL_SALVADOR.lat, EL_SALVADOR.lng], COUNTRY_ZOOM);
    L.control.zoom({ zoomInTitle: MAP_UI.ZOOM_IN, zoomOutTitle: MAP_UI.ZOOM_OUT }).addTo(map);
    L.control.attribution({ prefix: false }).addTo(map);

    let loaded = false;
    L.tileLayer(this.tileUrl, { maxZoom: 19, attribution: ATTRIBUTION })
      .on('tileload', () => { loaded = true; options.onTiles(true); })
      .on('tileerror', () => { if (!loaded) options.onTiles(false); })
      .addTo(map);

    const icon = L.icon({
      iconUrl: 'assets/leaflet/marker-icon.png',
      iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
      shadowUrl: 'assets/leaflet/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      shadowSize: [41, 41],
    });
    let marker: Leaflet.Marker | null = null;
    let picked: GeoPoint | null = null;

    const pick = (position: Leaflet.LatLng) => {
      const { lat, lng } = position.wrap();
      picked = { lat: roundCoordinate(lat), lng: roundCoordinate(lng) };
      options.onPick(picked);
    };
    if (options.editable) map.on('click', (event: Leaflet.LeafletMouseEvent) => pick(event.latlng));

    return {
      show: point => {
        if (!point) {
          marker?.remove();
          marker = null;
          return;
        }
        if (!marker) {
          marker = L.marker([point.lat, point.lng], {
            icon, draggable: options.editable, keyboard: options.editable, title: MAP_UI.MARKER, alt: MAP_UI.MARKER,
          }).addTo(map);
          marker.on('dragend', () => pick(marker!.getLatLng()));
        } else {
          marker.setLatLng([point.lat, point.lng]);
        }
        // A point chosen on the map is already in view: moving the map under the pointer would disorient.
        if (picked?.lat === point.lat && picked.lng === point.lng) return;
        map.setView([point.lat, point.lng], Math.max(map.getZoom(), PLACE_ZOOM), { animate: false });
      },
      center: () => {
        const { lat, lng } = map.getCenter().wrap();
        return { lat: roundCoordinate(lat), lng: roundCoordinate(lng) };
      },
      resize: () => map.invalidateSize(),
      destroy: () => map.remove(),
    };
  }

  // The stylesheet is its own bundle so that screens without a map do not download it.
  private loadStyles(): Promise<void> {
    this.styles ??= new Promise<void>((resolve, reject) => {
      const link = this.document.createElement('link');
      link.rel = 'stylesheet';
      link.href = new URL('map.css', this.document.baseURI).href;
      link.onload = () => resolve();
      link.onerror = () => {
        link.remove();
        this.styles = undefined;
        reject(new Error('map.css'));
      };
      this.document.head.appendChild(link);
    });
    return this.styles;
  }
}
