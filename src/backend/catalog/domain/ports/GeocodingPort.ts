/**
 * Puerto de geocodificación: convierte texto o coordenadas en una dirección
 * estructurada. La implementación concreta (Nominatim, Google…) vive en infraestructura.
 */
export interface GeocodedPlace {
  /** Nombre del lugar si el proveedor lo identifica (amenity, POI…). */
  placeName?: string;
  street?: string;
  houseNumber?: string;
  postalCode?: string;
  city?: string;
  /** Distrito/barrio tal como lo devuelve el proveedor (texto libre). */
  districtHint?: string;
  displayName: string;
  latitude: number;
  longitude: number;
}

export interface GeocodingPort {
  search(query: string): Promise<GeocodedPlace | null>;
  reverse(latitude: number, longitude: number): Promise<GeocodedPlace | null>;
}
