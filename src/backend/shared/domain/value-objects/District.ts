export type BarcelonaDistrictId =
  | 'ciutat-vella'
  | 'eixample'
  | 'sants-montjuic'
  | 'les-corts'
  | 'sarria-sant-gervasi'
  | 'gracia'
  | 'horta-guinardo'
  | 'nou-barris'
  | 'sant-andreu'
  | 'sant-marti';

export interface DistrictGeo {
  id: BarcelonaDistrictId;
  name: string;
  centroid: [number, number];
  polygon: Array<[number, number]>;
}

export const BARCELONA_BOUNDS = {
  minLat: 41.318,
  maxLat: 41.47,
  minLng: 2.052,
  maxLng: 2.23,
};

export const BARCELONA_DISTRICTS: DistrictGeo[] = [
  {
    id: 'ciutat-vella',
    name: 'Ciutat Vella',
    centroid: [41.3802, 2.1765],
    polygon: [
      [41.371, 2.164],
      [41.386, 2.167],
      [41.391, 2.186],
      [41.382, 2.196],
      [41.368, 2.189],
      [41.366, 2.174],
    ],
  },
  {
    id: 'eixample',
    name: 'Eixample',
    centroid: [41.3917, 2.1649],
    polygon: [
      [41.375, 2.145],
      [41.394, 2.143],
      [41.411, 2.167],
      [41.404, 2.189],
      [41.391, 2.186],
      [41.386, 2.167],
      [41.375, 2.163],
    ],
  },
  {
    id: 'sants-montjuic',
    name: 'Sants-Montjuïc',
    centroid: [41.3665, 2.1485],
    polygon: [
      [41.32, 2.12],
      [41.377, 2.12],
      [41.381, 2.143],
      [41.375, 2.163],
      [41.371, 2.164],
      [41.366, 2.174],
      [41.345, 2.172],
      [41.32, 2.15],
    ],
  },
  {
    id: 'les-corts',
    name: 'Les Corts',
    centroid: [41.3871, 2.1202],
    polygon: [
      [41.377, 2.095],
      [41.399, 2.096],
      [41.396, 2.143],
      [41.381, 2.143],
      [41.377, 2.12],
    ],
  },
  {
    id: 'sarria-sant-gervasi',
    name: 'Sarrià-Sant Gervasi',
    centroid: [41.402, 2.1225],
    polygon: [
      [41.396, 2.075],
      [41.432, 2.085],
      [41.425, 2.145],
      [41.409, 2.155],
      [41.396, 2.143],
      [41.399, 2.096],
    ],
  },
  {
    id: 'gracia',
    name: 'Gràcia',
    centroid: [41.4071, 2.158],
    polygon: [
      [41.396, 2.143],
      [41.409, 2.143],
      [41.421, 2.152],
      [41.419, 2.169],
      [41.405, 2.172],
      [41.396, 2.164],
    ],
  },
  {
    id: 'horta-guinardo',
    name: 'Horta-Guinardó',
    centroid: [41.4258, 2.162],
    polygon: [
      [41.409, 2.143],
      [41.445, 2.13],
      [41.449, 2.174],
      [41.425, 2.181],
      [41.409, 2.182],
      [41.405, 2.172],
      [41.419, 2.169],
      [41.421, 2.152],
    ],
  },
  {
    id: 'nou-barris',
    name: 'Nou Barris',
    centroid: [41.4415, 2.1769],
    polygon: [
      [41.425, 2.169],
      [41.466, 2.162],
      [41.468, 2.191],
      [41.44, 2.192],
      [41.425, 2.185],
    ],
  },
  {
    id: 'sant-andreu',
    name: 'Sant Andreu',
    centroid: [41.4355, 2.1935],
    polygon: [
      [41.416, 2.183],
      [41.44, 2.185],
      [41.46, 2.191],
      [41.452, 2.212],
      [41.422, 2.211],
      [41.414, 2.194],
    ],
  },
  {
    id: 'sant-marti',
    name: 'Sant Martí',
    centroid: [41.4095, 2.2015],
    polygon: [
      [41.384, 2.192],
      [41.404, 2.186],
      [41.416, 2.185],
      [41.422, 2.211],
      [41.415, 2.226],
      [41.392, 2.216],
    ],
  },
];

export const BARCELONA_MAJOR_ROADS: Array<{ name: string; points: Array<[number, number]> }> = [
  {
    name: 'Av. Diagonal',
    points: [
      [41.384, 2.104],
      [41.393, 2.144],
      [41.398, 2.168],
      [41.408, 2.203],
      [41.411, 2.222],
    ],
  },
  {
    name: 'Gran Via',
    points: [
      [41.367, 2.134],
      [41.375, 2.149],
      [41.389, 2.168],
      [41.403, 2.187],
      [41.419, 2.212],
    ],
  },
  {
    name: 'Av. Meridiana',
    points: [
      [41.391, 2.186],
      [41.407, 2.187],
      [41.429, 2.186],
      [41.455, 2.183],
    ],
  },
  {
    name: 'Av. del Paral·lel',
    points: [
      [41.375, 2.149],
      [41.375, 2.168],
      [41.375, 2.177],
    ],
  },
];

export const BARCELONA_METRO_STATIONS: Array<{ name: string; lines: string; lat: number; lng: number }> = [
  { name: 'Catalunya', lines: 'L1/L3', lat: 41.387, lng: 2.17 },
  { name: 'Paral·lel', lines: 'L2/L3', lat: 41.375, lng: 2.1688 },
  { name: 'Drassanes', lines: 'L3', lat: 41.3765, lng: 2.1739 },
  { name: 'Espanya', lines: 'L1/L3', lat: 41.375, lng: 2.1491 },
  { name: 'Sants Estació', lines: 'L3/L5', lat: 41.379, lng: 2.1404 },
  { name: 'Arc de Triomf', lines: 'L1', lat: 41.391, lng: 2.1806 },
  { name: 'Sagrada Família', lines: 'L2/L5', lat: 41.4036, lng: 2.1744 },
  { name: 'Diagonal', lines: 'L3/L5', lat: 41.3953, lng: 2.1618 },
  { name: 'Clot', lines: 'L1/L2', lat: 41.4098, lng: 2.187 },
  { name: 'Fabra i Puig', lines: 'L1', lat: 41.4301, lng: 2.1859 },
  { name: 'Via Júlia', lines: 'L4', lat: 41.4443, lng: 2.1779 },
  { name: 'Horta', lines: 'L5', lat: 41.4329, lng: 2.1583 },
  { name: 'Besòs Mar', lines: 'L4', lat: 41.4139, lng: 2.2167 },
  { name: 'Les Corts', lines: 'L3', lat: 41.3842, lng: 2.1306 },
];

const POSTAL_CODE_TO_DISTRICT: Record<string, BarcelonaDistrictId> = {
  '08001': 'ciutat-vella',
  '08002': 'ciutat-vella',
  '08003': 'ciutat-vella',
  '08004': 'sants-montjuic',
  '08005': 'sant-marti',
  '08006': 'sarria-sant-gervasi',
  '08007': 'eixample',
  '08008': 'eixample',
  '08009': 'eixample',
  '08010': 'eixample',
  '08011': 'eixample',
  '08012': 'gracia',
  '08013': 'eixample',
  '08014': 'sants-montjuic',
  '08015': 'eixample',
  '08016': 'nou-barris',
  '08017': 'sarria-sant-gervasi',
  '08018': 'sant-marti',
  '08019': 'sant-marti',
  '08020': 'sant-marti',
  '08021': 'sarria-sant-gervasi',
  '08022': 'sarria-sant-gervasi',
  '08023': 'gracia',
  '08024': 'gracia',
  '08025': 'eixample',
  '08026': 'sant-marti',
  '08027': 'sant-andreu',
  '08028': 'les-corts',
  '08029': 'les-corts',
  '08030': 'sant-andreu',
  '08031': 'horta-guinardo',
  '08032': 'horta-guinardo',
  '08033': 'nou-barris',
  '08034': 'les-corts',
  '08035': 'horta-guinardo',
  '08036': 'eixample',
  '08037': 'eixample',
  '08038': 'sants-montjuic',
  '08039': 'ciutat-vella',
  '08040': 'sants-montjuic',
  '08041': 'horta-guinardo',
  '08042': 'nou-barris',
};

function pointInPolygon(lat: number, lng: number, polygon: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function normalizePostalCode(postalCode?: string): string | null {
  if (!postalCode) return null;
  const digits = postalCode.replace(/\D/g, '');
  if (digits.length === 4 && digits.startsWith('8')) return `0${digits}`;
  if (digits.length === 5 && digits.startsWith('08')) return digits;
  return null;
}

export function resolveDistrict(
  lat?: number | null,
  lng?: number | null,
  postalCode?: string,
  addressHint?: string
): BarcelonaDistrictId {
  const cp = normalizePostalCode(postalCode);
  if (cp && POSTAL_CODE_TO_DISTRICT[cp]) {
    if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
      for (const d of BARCELONA_DISTRICTS) {
        if (pointInPolygon(lat, lng, d.polygon)) return d.id;
      }
    }
    return POSTAL_CODE_TO_DISTRICT[cp];
  }

  if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    for (const d of BARCELONA_DISTRICTS) {
      if (pointInPolygon(lat, lng, d.polygon)) return d.id;
    }
    let bestId: BarcelonaDistrictId = 'ciutat-vella';
    let bestDist = Infinity;
    for (const d of BARCELONA_DISTRICTS) {
      const dist = (lat - d.centroid[0]) ** 2 + (lng - d.centroid[1]) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        bestId = d.id;
      }
    }
    return bestId;
  }

  const text = (addressHint ?? '').toLowerCase();
  for (const d of BARCELONA_DISTRICTS) {
    if (text.includes(d.id.replace('-', ' ')) || text.includes(d.name.toLowerCase())) {
      return d.id;
    }
  }

  return 'ciutat-vella';
}

export function getDistrictName(id: BarcelonaDistrictId): string {
  return BARCELONA_DISTRICTS.find((d) => d.id === id)?.name ?? id;
}
