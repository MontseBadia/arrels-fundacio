/**
 * Puerto para descubrir datos de contacto públicos (teléfono, email, web) de un lugar.
 * Varias fuentes (OSM, Google Places, la propia web) se combinan en aplicación.
 */
export interface PlaceContacts {
  phone?: string;
  email?: string;
  website?: string;
}

export interface PlaceContactQuery {
  name?: string;
  latitude: number;
  longitude: number;
}

export interface PlaceContactSource {
  readonly id: 'google_places' | 'openstreetmap';
  find(query: PlaceContactQuery): Promise<PlaceContacts | null>;
}

export interface WebsiteContactScraperPort {
  /** Lee la web pública (home + página de contacto) y extrae email/teléfono. */
  scrape(website: string): Promise<Pick<PlaceContacts, 'phone' | 'email'> | null>;
}
