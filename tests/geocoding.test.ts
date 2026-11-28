import { describe, expect, it, vi } from 'vitest';
import { FindCenterContactsUseCase } from '@/backend/catalog/application/backoffice/FindCenterContactsUseCase';
import { ResolveCenterLocationUseCase } from '@/backend/catalog/application/backoffice/ResolveCenterLocationUseCase';
import type { GeocodedPlace, GeocodingPort } from '@/backend/catalog/domain/ports/GeocodingPort';
import type {
  PlaceContactSource,
  WebsiteContactScraperPort,
} from '@/backend/catalog/domain/ports/PlaceContactPort';
import {
  extractContactsFromHtml,
  normalizeEmail,
  normalizePhone,
} from '@/backend/catalog/domain/services/ContactExtraction';
import {
  extractGoogleMapsLinkInfo,
  parseGoogleMapsInput,
} from '@/backend/catalog/domain/services/GoogleMapsUrl';

const RIERETA: GeocodedPlace = {
  street: 'Carrer de la Riereta',
  houseNumber: '24',
  postalCode: '08001',
  city: 'Barcelona',
  districtHint: 'Ciutat Vella',
  displayName: '24, Carrer de la Riereta, el Raval, Ciutat Vella, Barcelona, 08001, España',
  latitude: 41.3778198,
  longitude: 2.1688063,
};

function fakeGeocoder(): GeocodingPort & { search: ReturnType<typeof vi.fn>; reverse: ReturnType<typeof vi.fn> } {
  return {
    search: vi.fn(async () => RIERETA),
    reverse: vi.fn(async (lat: number, lng: number) => ({ ...RIERETA, latitude: lat, longitude: lng })),
  };
}

describe('GoogleMapsUrl', () => {
  it('acepta solo hosts de Google Maps', () => {
    expect(parseGoogleMapsInput('https://maps.app.goo.gl/abc123')).not.toBeNull();
    expect(parseGoogleMapsInput('www.google.es/maps/place/X')).not.toBeNull();
    expect(parseGoogleMapsInput('https://evil.example.com/maps')).toBeNull();
    expect(parseGoogleMapsInput('http://169.254.169.254/latest')).toBeNull();
  });

  it('prioriza las coordenadas del lugar (!3d!4d) y extrae el nombre', () => {
    const url = new URL(
      'https://www.google.com/maps/place/Arrels+Fundaci%C3%B3/@41.3779,2.1661,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d41.3778198!4d2.1688063!16s'
    );
    expect(extractGoogleMapsLinkInfo(url)).toMatchObject({
      placeName: 'Arrels Fundació',
      latitude: 41.3778198,
      longitude: 2.1688063,
    });
  });

  it('entiende enlaces de búsqueda con q=', () => {
    expect(
      extractGoogleMapsLinkInfo(new URL('https://maps.google.com/?q=41.38,2.17'))
    ).toMatchObject({ latitude: 41.38, longitude: 2.17 });
    expect(
      extractGoogleMapsLinkInfo(
        new URL('https://www.google.com/maps/search/?api=1&query=Carrer+Riereta+24')
      )
    ).toMatchObject({ query: 'Carrer Riereta 24' });
  });
});

describe('ResolveCenterLocationUseCase', () => {
  it('desde un enlace de Google Maps rellena nombre, dirección, CP y distrito', async () => {
    const geocoder = fakeGeocoder();
    const useCase = new ResolveCenterLocationUseCase(geocoder, async () => null);
    const result = await useCase.execute({
      source: 'google_maps',
      googleMapsUrl:
        'https://www.google.com/maps/place/Arrels+Fundaci%C3%B3/@41.3779,2.1661,17z/data=!3d41.3778198!4d2.1688063',
    });
    expect(geocoder.reverse).toHaveBeenCalledWith(41.3778198, 2.1688063);
    expect(result).toMatchObject({
      name: 'Arrels Fundació',
      address: 'Carrer de la Riereta, 24',
      postalCode: '08001',
      district: 'ciutat-vella',
    });
  });

  it('expande enlaces cortos antes de interpretarlos', async () => {
    const geocoder = fakeGeocoder();
    const expander = vi.fn(
      async () => new URL('https://www.google.com/maps/place/Casal/@41.3778,2.1688,17z')
    );
    const useCase = new ResolveCenterLocationUseCase(geocoder, expander);
    const result = await useCase.execute({
      source: 'google_maps',
      googleMapsUrl: 'https://maps.app.goo.gl/xyz',
    });
    expect(expander).toHaveBeenCalled();
    expect(result?.name).toBe('Casal');
    expect(result?.googleMapsUrl).toBe('https://maps.app.goo.gl/xyz');
  });

  it('desde una dirección escrita devuelve CP, distrito y un enlace de Maps', async () => {
    const useCase = new ResolveCenterLocationUseCase(fakeGeocoder(), async () => null);
    const result = await useCase.execute({ source: 'address', address: 'Riereta 24' });
    expect(result).toMatchObject({ postalCode: '08001', district: 'ciutat-vella' });
    expect(result?.googleMapsUrl).toContain('google.com/maps/search');
  });

  it('rechaza enlaces que no son de Google Maps', async () => {
    const useCase = new ResolveCenterLocationUseCase(fakeGeocoder(), async () => null);
    await expect(
      useCase.execute({ source: 'google_maps', googleMapsUrl: 'https://example.com' })
    ).rejects.toThrow(/Google Maps/);
  });
});

describe('ContactExtraction', () => {
  it('normaliza teléfonos españoles y filtra emails basura', () => {
    expect(normalizePhone('+34 934 412 990')).toBe('93 441 29 90');
    expect(normalizePhone('tel:600-123-456')).toBe('600 123 456');
    expect(normalizeEmail('mailto:Info@ArrelsFundacio.org?subject=Hola')).toBe(
      'info@arrelsfundacio.org'
    );
    expect(normalizeEmail('noreply@arrelsfundacio.org')).toBeUndefined();
    expect(normalizeEmail('icon@2x.png')).toBeUndefined();
  });

  it('extrae email del propio dominio, teléfono fijo y enlace de contacto desde HTML', () => {
    const html = `
      <html><body>
        <a href="mailto:otro@gmail.com">Gmail</a>
        <a href="mailto:info@arrelsfundacio.org">Info</a>
        <a href="tel:+34934412990">Llamar</a>
        <a href="/contacte/">Contacte</a>
      </body></html>
    `;
    const res = extractContactsFromHtml(html, new URL('https://www.arrelsfundacio.org/'));
    expect(res.emails[0]).toBe('info@arrelsfundacio.org');
    expect(res.phones[0]).toBe('93 441 29 90');
    expect(res.contactPageUrl).toBe('https://www.arrelsfundacio.org/contacte/');
  });
});

describe('FindCenterContactsUseCase', () => {
  it('combina fuentes por prioridad y completa el email leyendo la web', async () => {
    const google: PlaceContactSource = {
      id: 'google_places',
      find: vi.fn(async () => ({
        phone: '93 441 29 90',
        website: 'https://www.arrelsfundacio.org',
      })),
    };
    const osm: PlaceContactSource = {
      id: 'openstreetmap',
      find: vi.fn(async () => ({ phone: '93 000 00 00' })),
    };
    const scraper: WebsiteContactScraperPort = {
      scrape: vi.fn(async () => ({ email: 'info@arrelsfundacio.org' })),
    };

    const uc = new FindCenterContactsUseCase([google, osm], scraper);
    const res = await uc.execute({
      name: 'Arrels Fundació',
      latitude: 41.3778,
      longitude: 2.1688,
    });

    expect(res).toEqual({
      phone: '93 441 29 90',
      website: 'https://www.arrelsfundacio.org',
      email: 'info@arrelsfundacio.org',
      sources: {
        phone: 'google_places',
        website: 'google_places',
        email: 'website',
      },
    });
    expect(scraper.scrape).toHaveBeenCalledWith('https://www.arrelsfundacio.org');
  });

  it('si ya llega una web conocida, la lee directamente para completar teléfono y email', async () => {
    const emptySource: PlaceContactSource = {
      id: 'openstreetmap',
      find: vi.fn(async () => null),
    };
    const scraper: WebsiteContactScraperPort = {
      scrape: vi.fn(async () => ({
        phone: '93 441 29 90',
        email: 'info@arrelsfundacio.org',
      })),
    };

    const uc = new FindCenterContactsUseCase([emptySource], scraper);
    const res = await uc.execute({
      latitude: 41.3778,
      longitude: 2.1688,
      website: 'arrelsfundacio.org',
    });

    expect(res.phone).toBe('93 441 29 90');
    expect(res.email).toBe('info@arrelsfundacio.org');
    expect(res.sources).toEqual({ phone: 'website', email: 'website' });
  });
});
