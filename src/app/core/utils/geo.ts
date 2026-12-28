export interface GeoPoint {
  lat: number;
  lng: number;
}

const DECIMALS = 7;

export const roundCoordinate = (value: number): number => Number(value.toFixed(DECIMALS));

export function toGeoPoint(lat: number | null | undefined, lng: number | null | undefined): GeoPoint | null {
  if (lat == null || lng == null) return null;
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export const osmViewUrl = ({ lat, lng }: GeoPoint): string =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;

export const osmDirectionsUrl = ({ lat, lng }: GeoPoint): string =>
  `https://www.openstreetmap.org/directions?to=${encodeURIComponent(`${lat},${lng}`)}`;
