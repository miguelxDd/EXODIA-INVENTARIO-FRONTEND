import { osmDirectionsUrl, osmViewUrl, roundCoordinate, toGeoPoint } from './geo';

describe('geo', () => {
  it('should build a point only from two coordinates in range', () => {
    expect(toGeoPoint(13.7, -89.2)).toEqual({ lat: 13.7, lng: -89.2 });
    expect(toGeoPoint(0, 0)).toEqual({ lat: 0, lng: 0 });
    expect(toGeoPoint(13.7, null)).toBeNull();
    expect(toGeoPoint(91, -89.2)).toBeNull();
  });

  it('should keep the seven decimals the API stores', () => {
    expect(roundCoordinate(13.123456789)).toBe(13.1234568);
  });

  it('should link to the OpenStreetMap marker and directions', () => {
    const point = { lat: 13.7, lng: -89.2 };

    expect(osmViewUrl(point)).toBe('https://www.openstreetmap.org/?mlat=13.7&mlon=-89.2#map=17/13.7/-89.2');
    expect(osmDirectionsUrl(point)).toBe('https://www.openstreetmap.org/directions?to=13.7%2C-89.2');
  });
});
