import { BARCELONA_DISTRICTS } from '@/backend/shared/domain/value-objects/District';
import type { ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { drawCategoryPin, drawSocialPin, PIN_ASPECT } from './pdf-pictograms';
import { PDF_THEME, type PdfTheme } from './pdf-theme';
import { makeMercatorFrame, metersPerPoint, projectMercator, type Basemap } from './pdf-tiles';

/**
 * Lugar a dibujar en el mapa: pictograma de su tema (pin cuya punta es la ubicación exacta) con el
 * número de la ficha justo debajo.
 */
export interface MapMarker {
  num: number;
  lat: number;
  lng: number;
  /** Tema principal del lugar (pictograma del pin). */
  category: ServiceCategory;
  /** Servicios Sociales (SIS, SAIER, CUESB): pin oscuro con escudo. */
  social?: boolean;
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

type LatLng = [number, number];

/**
 * Ejes de referencia simplificados (aprox.) para orientarse en papel. No pretenden ser un callejero:
 * solo las grandes avenidas que cualquier persona reconoce.
 */
const REFERENCE_STREETS: Array<{
  name: string;
  points: LatLng[];
  major: boolean;
}> = [
  {
    name: 'Av. Diagonal',
    major: true,
    points: [
      [41.3845, 2.111],
      [41.3926, 2.1435],
      [41.3958, 2.161],
      [41.3997, 2.1676],
      [41.4036, 2.1874],
      [41.4105, 2.217],
    ],
  },
  {
    name: 'Gran Via',
    major: true,
    points: [
      [41.3665, 2.1335],
      [41.375, 2.1491],
      [41.38, 2.156],
      [41.3858, 2.1638],
      [41.3889, 2.1683],
      [41.3947, 2.1756],
      [41.4036, 2.1874],
      [41.419, 2.211],
    ],
  },
  {
    name: 'Av. Meridiana',
    major: true,
    points: [
      [41.3913, 2.1866],
      [41.4036, 2.1874],
      [41.414, 2.187],
      [41.43, 2.186],
      [41.445, 2.183],
      [41.459, 2.182],
    ],
  },
  {
    name: 'Av. Paral·lel',
    major: true,
    points: [
      [41.3751, 2.149],
      [41.3753, 2.16],
      [41.3745, 2.169],
      [41.3742, 2.1752],
    ],
  },
  {
    name: 'La Rambla',
    major: false,
    points: [
      [41.387, 2.17],
      [41.3817, 2.1728],
      [41.38, 2.1739],
      [41.3759, 2.1779],
    ],
  },
  {
    name: 'Via Laietana',
    major: false,
    points: [
      [41.3893, 2.1735],
      [41.3853, 2.177],
      [41.383, 2.179],
      [41.3808, 2.1828],
    ],
  },
  {
    name: 'Pg. de Gràcia',
    major: false,
    points: [
      [41.387, 2.17],
      [41.3917, 2.1649],
      [41.3958, 2.161],
    ],
  },
];

const METRO_STATIONS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Catalunya', lat: 41.387, lng: 2.17 },
  { name: 'Paral·lel', lat: 41.375, lng: 2.1688 },
  { name: 'Drassanes', lat: 41.3765, lng: 2.1739 },
  { name: 'Liceu', lat: 41.3807, lng: 2.1734 },
  { name: 'Universitat', lat: 41.3859, lng: 2.1636 },
  { name: 'Urquinaona', lat: 41.3889, lng: 2.1733 },
  { name: 'Jaume I', lat: 41.3838, lng: 2.1777 },
  { name: 'Sant Antoni', lat: 41.38, lng: 2.1627 },
  { name: 'Poble Sec', lat: 41.3741, lng: 2.1609 },
  { name: 'Barceloneta', lat: 41.3824, lng: 2.1858 },
  { name: 'Arc de Triomf', lat: 41.391, lng: 2.1806 },
  { name: 'Espanya', lat: 41.375, lng: 2.1491 },
  { name: 'Sants Estació', lat: 41.379, lng: 2.1404 },
  { name: 'Diagonal', lat: 41.3953, lng: 2.1618 },
  { name: 'Sagrada Família', lat: 41.4036, lng: 2.1744 },
  { name: 'Marina', lat: 41.3951, lng: 2.1882 },
  { name: 'Clot', lat: 41.4098, lng: 2.187 },
  { name: 'Fabra i Puig', lat: 41.4301, lng: 2.1859 },
  { name: 'Via Júlia', lat: 41.4443, lng: 2.1779 },
  { name: 'Horta', lat: 41.4329, lng: 2.1583 },
  { name: 'Les Corts', lat: 41.3842, lng: 2.1306 },
];

/** Zona del centro donde se concentran la mayoría de recursos (Ciutat Vella y alrededores). */
export const CENTER_ZONE: GeoBounds = {
  minLat: 41.369,
  maxLat: 41.3965,
  minLng: 2.149,
  maxLng: 2.1935,
};

const COS_LAT = Math.cos((41.39 * Math.PI) / 180);

export function inBounds(m: { lat: number; lng: number }, b: GeoBounds): boolean {
  return m.lat >= b.minLat && m.lat <= b.maxLat && m.lng >= b.minLng && m.lng <= b.maxLng;
}

/** Caja que contiene los puntos, con margen y un tamaño mínimo para que el mapa tenga contexto. */
export function fitBounds(
  points: Array<{ lat: number; lng: number }>,
  minSpanLat = 0.02,
  padRatio = 0.08,
): GeoBounds {
  if (points.length === 0) {
    return { minLat: 41.35, maxLat: 41.45, minLng: 2.1, maxLng: 2.22 };
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  const cLat = (minLat + maxLat) / 2;
  const cLng = (minLng + maxLng) / 2;
  const spanLat = Math.max(maxLat - minLat, minSpanLat) * (1 + padRatio * 2);
  const spanLng = Math.max(maxLng - minLng, minSpanLat / COS_LAT) * (1 + padRatio * 2);
  return {
    minLat: cLat - spanLat / 2,
    maxLat: cLat + spanLat / 2,
    minLng: cLng - spanLng / 2,
    maxLng: cLng + spanLng / 2,
  };
}

interface Projection {
  project: (lat: number, lng: number) => [number, number];
  /** Metros reales por punto del papel (para la barra de escala). */
  metersPerPt: number;
}

/** Web Mercator (la misma que las teselas) para que los números caigan sobre su calle. */
function makeProjection(b: GeoBounds, x: number, y: number, w: number, h: number): Projection {
  const frame = makeMercatorFrame(b, x, y, w, h);
  return {
    metersPerPt: metersPerPoint(frame, (b.minLat + b.maxLat) / 2),
    project: (lat, lng) => projectMercator(frame, lat, lng),
  };
}

/** Tamaño de los marcadores (pt): pin con pictograma + número debajo. */
export interface MarkerSize {
  pinH: number;
  badgeH: number;
  fontSize: number;
}

/** Mapa general (muchos lugares) y mapa ampliado del centro. */
export const MARKER_SIZES = {
  overview: { pinH: 17, badgeH: 9, fontSize: 6.8 },
  detailed: { pinH: 23, badgeH: 11, fontSize: 8.4 },
} as const satisfies Record<string, MarkerSize>;

/** El número cuelga de la punta del pin, solapándola un poco para que se lean como una sola pieza. */
const BADGE_OVERLAP = 1.6;

function badgeWidth(doc: PDFKit.PDFDocument, num: number, size: MarkerSize): number {
  doc.font('Helvetica-Bold').fontSize(size.fontSize);
  return Math.max(size.badgeH + 1, doc.widthOfString(String(num)) + size.fontSize * 0.75);
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Caja que ocupa un marcador con la punta del pin en (tx, ty): pin arriba, número debajo. */
function markerBox(tx: number, ty: number, w: number, size: MarkerSize): Box {
  return { x: tx - w / 2, y: ty - size.pinH, w, h: size.pinH + size.badgeH - BADGE_OVERLAP };
}

/** Zona a evitar. `soft`: se tolera rozarla (p. ej. el borde del recuadro del centro). */
interface AvoidBox extends Box {
  soft?: boolean;
}

interface PlacedMarker {
  marker: MapMarker;
  /** Ubicación real. */
  ax: number;
  ay: number;
  /** Punta del pin (= ubicación real salvo si se ha tenido que apartar). */
  x: number;
  y: number;
  w: number;
}

function overlap(a: Box, b: Box, gap: number): number {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap;
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap;
  return ox > 0 && oy > 0 ? Math.min(ox, oy) : 0;
}

function segmentsCross(a: [number, number, number, number], b: [number, number, number, number]): boolean {
  const orient = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  const [ax, ay, bx, by] = a;
  const [cx, cy, dx, dy] = b;
  return (
    orient(ax, ay, bx, by, cx, cy) * orient(ax, ay, bx, by, dx, dy) < 0 &&
    orient(cx, cy, dx, dy, ax, ay) * orient(cx, cy, dx, dy, bx, by) < 0
  );
}

/** ¿El segmento atraviesa la caja? (muestreo; basta para penalizar líneas guía que tapan marcadores) */
function segmentHitsBox(seg: [number, number, number, number], box: Box): boolean {
  const [x1, y1, x2, y2] = seg;
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 3));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    if (px > box.x && px < box.x + box.w && py > box.y && py < box.y + box.h) return true;
  }
  return false;
}

/**
 * Colocación voraz: cada marcador va con la punta sobre su ubicación si cabe; si no, se aparta en
 * anillos crecientes y una línea fina lo une a su punto. Así pictogramas y números no se tapan.
 */
function placeMarkers(
  doc: PDFKit.PDFDocument,
  markers: Array<{ marker: MapMarker; x: number; y: number }>,
  frame: Box,
  avoid: AvoidBox[],
  size: MarkerSize,
): PlacedMarker[] {
  const placed: Array<PlacedMarker & { box: Box; leader?: [number, number, number, number] }> = [];
  const gap = 1.2;
  const fh = size.pinH + size.badgeH;
  const near = fh * 1.3;
  const neighbours = (m: { x: number; y: number }) =>
    markers.filter((o) => Math.hypot(o.x - m.x, o.y - m.y) < near).length;
  const order = [...markers].sort((a, b) => neighbours(a) - neighbours(b) || a.marker.num - b.marker.num);

  const pinMidY = (ty: number) => ty - size.pinH * 0.55;
  const score = (box: Box, self: number, leader?: [number, number, number, number]): number => {
    let penalty = 0;
    if (leader) {
      // Líneas guía: que no crucen otras ni pasen por encima de otros marcadores
      for (const p of placed) {
        if (p.leader && segmentsCross(leader, p.leader)) penalty += 8;
        if (segmentHitsBox(leader, p.box)) penalty += 8;
      }
    }
    if (box.x < frame.x + 2 || box.x + box.w > frame.x + frame.w - 2) penalty += 1000;
    if (box.y < frame.y + 2 || box.y + box.h > frame.y + frame.h - 2) penalty += 1000;
    for (const a of avoid) {
      const o = overlap(box, a, 0);
      if (o > 0) penalty += a.soft ? 24 + o * 4 : 500;
    }
    for (const p of placed) {
      const o = overlap(box, p.box, gap);
      if (o > 0) penalty += 100 + o * 10;
    }
    // No tapar la ubicación real de otro lugar
    for (const m of markers) {
      if (m.marker.num === self) continue;
      if (m.x > box.x - 1 && m.x < box.x + box.w + 1 && m.y > box.y - 1 && m.y < box.y + box.h + 1) penalty += 20;
    }
    return penalty;
  };

  for (const m of order) {
    const w = Math.max(size.pinH * PIN_ASPECT, badgeWidth(doc, m.marker.num, size));
    // Dirección preferida: alejarse del centro de masas de los vecinos
    const close = markers.filter((o) => o.marker.num !== m.marker.num && Math.hypot(o.x - m.x, o.y - m.y) < near);
    let prefAngle = -Math.PI / 4;
    if (close.length > 0) {
      const mx = close.reduce((s, o) => s + o.x, 0) / close.length;
      const my = close.reduce((s, o) => s + o.y, 0) / close.length;
      if (Math.hypot(m.x - mx, m.y - my) > 0.5) prefAngle = Math.atan2(m.y - my, m.x - mx);
    }

    let best = { x: m.x, y: m.y, score: score(markerBox(m.x, m.y, w, size), m.marker.num) };
    if (best.score > 0) {
      const rings = [0.75, 1.05, 1.4, 1.8, 2.3, 2.9, 3.6, 4.4];
      for (const k of rings) {
        const dist = fh * k;
        let ringClear = false;
        const steps = 20;
        for (let s = 0; s < steps; s++) {
          const sign = s % 2 === 0 ? 1 : -1;
          const angle = prefAngle + sign * Math.ceil(s / 2) * ((2 * Math.PI) / steps);
          const tx = m.x + Math.cos(angle) * dist;
          // El marcador ya ocupa más hacia arriba que hacia abajo: se compensa al apartarlo
          const ty = m.y + Math.sin(angle) * dist + size.pinH * 0.35;
          const leader: [number, number, number, number] = [m.x, m.y, tx, pinMidY(ty)];
          const base = score(markerBox(tx, ty, w, size), m.marker.num, leader);
          // Cuanto más lejos, peor: la línea guía larga cuesta leerla
          const sc = base + dist * 0.15;
          if (sc < best.score) best = { x: tx, y: ty, score: sc };
          if (base < 25) ringClear = true;
        }
        // Primer anillo con hueco libre: se elige lo mejor de ese anillo y no se va más lejos
        if (ringClear) break;
      }
    }
    const moved = Math.hypot(best.x - m.x, best.y - m.y) > 0.5;
    placed.push({
      marker: m.marker,
      ax: m.x,
      ay: m.y,
      x: best.x,
      y: best.y,
      w,
      box: markerBox(best.x, best.y, w, size),
      leader: moved ? [m.x, m.y, best.x, pinMidY(best.y)] : undefined,
    });
  }
  return placed;
}

/**
 * Marcador del mapa con la punta del pin en (tx, ty): pictograma del tema y, colgando de la punta,
 * el número de la ficha en una pastilla roja (o oscura para Servicios Sociales) con borde blanco.
 */
export function drawMapMarker(
  doc: PDFKit.PDFDocument,
  marker: Pick<MapMarker, 'num' | 'category' | 'social'>,
  tx: number,
  ty: number,
  size: MarkerSize,
  theme: PdfTheme = PDF_THEME,
): void {
  const pinW = size.pinH * PIN_ASPECT;
  const label = String(marker.num);
  const bw = badgeWidth(doc, marker.num, size);
  const by = ty - BADGE_OVERLAP;
  const fill = marker.social ? theme.social : theme.marker;
  doc.save();
  // Halo blanco del pin para que se separe del callejero
  doc
    .circle(tx, ty - size.pinH + pinW / 2, pinW / 2 + 0.9)
    .fillColor('#FFFFFF')
    .fill();
  if (marker.social) drawSocialPin(doc, tx - pinW / 2, ty - size.pinH, size.pinH);
  else drawCategoryPin(doc, marker.category, tx - pinW / 2, ty - size.pinH, size.pinH);
  const halo = 0.9;
  doc
    .roundedRect(tx - bw / 2 - halo, by - halo, bw + halo * 2, size.badgeH + halo * 2, size.badgeH / 2 + halo)
    .fillColor('#FFFFFF')
    .fill();
  doc
    .roundedRect(tx - bw / 2, by, bw, size.badgeH, size.badgeH / 2)
    .fillColor(fill)
    .fill();
  doc.font('Helvetica-Bold').fontSize(size.fontSize).fillColor('#FFFFFF');
  doc.text(label, tx - bw / 2 - 2, by + size.badgeH / 2 - size.fontSize * 0.36, {
    width: bw + 4,
    align: 'center',
    lineBreak: false,
  });
  doc.restore();
}

function drawPolyline(doc: PDFKit.PDFDocument, pts: Array<[number, number]>): void {
  if (pts.length < 2) return;
  doc.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) doc.lineTo(pts[i][0], pts[i][1]);
}

export function drawMetroSymbol(doc: PDFKit.PDFDocument, x: number, y: number, size = 6.4): void {
  doc.save();
  doc
    .rect(x - size / 2, y - size / 2, size, size)
    .fillColor('#FFFFFF')
    .fill();
  doc
    .lineWidth(0.7)
    .rect(x - size / 2, y - size / 2, size, size)
    .strokeColor('#555555')
    .stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(size * 0.78)
    .fillColor('#555555');
  doc.text('M', x - size / 2, y - size * 0.3, {
    width: size,
    align: 'center',
    lineBreak: false,
  });
  doc.restore();
}

export function drawNumberBadge(
  doc: PDFKit.PDFDocument,
  num: number,
  cx: number,
  cy: number,
  r?: number,
  halo = 1,
  fill = '#000000',
): void {
  const radius = r ?? (num >= 100 ? 7.6 : 6.8);
  const label = String(num);
  const size = label.length >= 3 ? radius * 1.0 : radius * 1.18;
  doc.save();
  doc
    .circle(cx, cy, radius + halo)
    .fillColor('#FFFFFF')
    .fill();
  doc.circle(cx, cy, radius).fillColor(fill).fill();
  doc.font('Helvetica-Bold').fontSize(size).fillColor('#FFFFFF');
  doc.text(label, cx - radius - 2, cy - size * 0.36, {
    width: radius * 2 + 4,
    align: 'center',
    lineBreak: false,
  });
  doc.restore();
}

function drawScaleBar(doc: PDFKit.PDFDocument, x: number, y: number, w: number, metersPerPt: number): void {
  const candidates = [100, 200, 250, 500, 1000, 2000];
  const target = w * 0.14 * metersPerPt;
  const meters = candidates.reduce((best, c) => (Math.abs(c - target) < Math.abs(best - target) ? c : best));
  const barW = meters / metersPerPt;
  const bx = x + 10;
  const by = y + 14;
  const scaleText = meters >= 1000 ? `${meters / 1000} km` : `${meters} m`;
  doc.font('Helvetica').fontSize(7);
  const textW = doc.widthOfString(scaleText);
  doc
    .rect(x + 4, y + 4, barW + textW + 16, 16)
    .fillColor('#FFFFFF')
    .fill();
  doc
    .lineWidth(1.4)
    .strokeColor('#000000')
    .moveTo(bx, by)
    .lineTo(bx + barW, by)
    .stroke();
  doc
    .lineWidth(1)
    .moveTo(bx, by - 3)
    .lineTo(bx, by + 2)
    .moveTo(bx + barW, by - 3)
    .lineTo(bx + barW, by + 2)
    .stroke();
  doc.fillColor('#000000');
  doc.text(scaleText, bx + barW + 4, by - 3.5, { lineBreak: false });
}

function drawBasemap(
  doc: PDFKit.PDFDocument,
  basemap: Basemap,
  x: number,
  y: number,
  w: number,
  h: number,
  wash: number,
): void {
  for (const t of basemap.tiles) {
    // +0.4 pt de solape para que no se vean juntas blancas entre teselas al imprimir
    doc.image(t.data, t.px, t.py, { width: t.size + 0.4, height: t.size + 0.4 });
  }
  // Velo blanco: aclara el mapa para que los números destaquen y ahorra tinta.
  doc.save();
  doc.rect(x, y, w, h).fillColor('#FFFFFF').fillOpacity(wash).fill();
  doc.restore();
}

function drawVectorBase(
  doc: PDFKit.PDFDocument,
  project: Projection['project'],
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawMapOptions,
): void {
  // 1. Distritos: tierra en gris muy claro, límites blancos
  for (const district of BARCELONA_DISTRICTS) {
    const pts = district.polygon.map(([la, ln]) => project(la, ln));
    drawPolyline(doc, pts);
    doc.closePath();
    doc.fillColor(opts.detailed ? '#F3F3F3' : '#EBEBEB').fill();
  }
  doc.lineWidth(opts.detailed ? 2.4 : 1.6).strokeColor('#FFFFFF');
  for (const district of BARCELONA_DISTRICTS) {
    drawPolyline(
      doc,
      district.polygon.map(([la, ln]) => project(la, ln)),
    );
    doc.closePath().stroke();
  }

  // 2. Nombres de distrito
  doc
    .font('Helvetica-Bold')
    .fontSize(opts.detailed ? 9 : 7)
    .fillColor('#9A9A9A');
  for (const district of BARCELONA_DISTRICTS) {
    const [cx, cy] = project(district.centroid[0], district.centroid[1]);
    if (cx < x || cx > x + w || cy < y || cy > y + h) continue;
    doc.text(district.name.toUpperCase(), cx - 60, cy - 4, {
      width: 120,
      align: 'center',
      lineBreak: false,
      characterSpacing: 0.6,
    });
  }

  // 3. Grandes ejes
  for (const street of REFERENCE_STREETS) {
    if (!street.major && !opts.detailed) continue;
    const pts = street.points.map(([la, ln]) => project(la, ln));
    doc
      .lineWidth(opts.detailed ? 3.2 : 1.8)
      .strokeColor('#C4C4C4')
      .lineCap('round')
      .lineJoin('round');
    drawPolyline(doc, pts);
    doc.stroke();
  }
  if (opts.detailed) {
    doc.font('Helvetica-Oblique').fontSize(7).fillColor('#7A7A7A');
    for (const street of REFERENCE_STREETS) {
      const pts = street.points.map(([la, ln]) => project(la, ln));
      // Etiqueta en el tramo visible más largo
      let bestIdx = -1;
      let bestLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2;
        if (midX < x + 30 || midX > x + w - 30 || midY < y + 12 || midY > y + h - 12) continue;
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len > bestLen) {
          bestLen = len;
          bestIdx = i;
        }
      }
      const textW = doc.widthOfString(street.name);
      if (bestIdx < 0 || bestLen < textW + 10) continue;
      const [x1, y1] = pts[bestIdx];
      const [x2, y2] = pts[bestIdx + 1];
      let angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      doc.save();
      doc.rotate(angle, { origin: [mx, my] });
      doc.text(street.name, mx - textW / 2, my - 9, { lineBreak: false });
      doc.restore();
    }
  }

  // 4. Metro (solo mapa detallado: en el general ensucia)
  if (opts.detailed) {
    for (const st of METRO_STATIONS) {
      const [sx, sy] = project(st.lat, st.lng);
      if (sx < x + 4 || sx > x + w - 4 || sy < y + 4 || sy > y + h - 4) continue;
      drawMetroSymbol(doc, sx, sy, 7);
      doc.font('Helvetica').fontSize(6.8).fillColor('#666666');
      doc.text(st.name, sx + 5.5, sy - 2.6, { lineBreak: false });
    }
  }

  // 5. Mar
  if (opts.seaLabel) {
    const [sx, sy] = project(41.372, 2.205);
    if (sx > x && sx < x + w - 40 && sy > y && sy < y + h) {
      doc
        .font('Helvetica-Oblique')
        .fontSize(opts.detailed ? 9 : 8)
        .fillColor('#9A9A9A');
      doc.text(opts.seaLabel, sx - 50, sy, {
        width: 100,
        align: 'center',
        lineBreak: false,
      });
    }
  }
}

export interface DrawMapOptions {
  bounds: GeoBounds;
  markers: MapMarker[];
  detailed: boolean;
  /** Zona a recuadrar (sus marcadores se muestran en el mapa ampliado). */
  hideZone?: { bounds: GeoBounds; label: string };
  seaLabel?: string;
  /** Mapa base real (teselas). Si falta, se dibuja el esquema vectorial aproximado. */
  basemap?: Basemap | null;
  /** Créditos del mapa base (obligatorios si hay teselas). */
  attribution?: string;
  /** Colores de Arrels. */
  theme?: PdfTheme;
}

/**
 * Mapa con pictogramas numerados. Con teselas: callejero real (ICGC, en color) aclarado. Sin teselas: distritos,
 * grandes ejes y metro aproximados.
 */
export function drawGuideMap(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: DrawMapOptions,
): void {
  const { project, metersPerPt } = makeProjection(opts.bounds, x, y, w, h);
  const real = Boolean(opts.basemap);
  const theme = opts.theme ?? PDF_THEME;

  doc.save();
  doc.rect(x, y, w, h).fillColor('#FFFFFF').fill();
  doc.rect(x, y, w, h).clip();

  if (opts.basemap) drawBasemap(doc, opts.basemap, x, y, w, h, theme.basemapWash);
  else drawVectorBase(doc, project, x, y, w, h, opts);

  // Recuadro del centro (mapa ampliado aparte)
  const avoid: AvoidBox[] = [];
  if (opts.hideZone) {
    const [zx1, zy1] = project(opts.hideZone.bounds.maxLat, opts.hideZone.bounds.minLng);
    const [zx2, zy2] = project(opts.hideZone.bounds.minLat, opts.hideZone.bounds.maxLng);
    const zone = { x: zx1, y: zy1, w: zx2 - zx1, h: zy2 - zy1 };
    // Un marcador de fuera puede rozar el borde del recuadro si no cabe en otro sitio, nunca el rótulo
    avoid.push({ ...zone, soft: true });
    doc.save();
    // Con mapa real se deja entrever el callejero bajo un velo; sin él, recuadro blanco.
    doc
      .rect(zone.x, zone.y, zone.w, zone.h)
      .fillColor('#FFFFFF')
      .fillOpacity(real ? 0.72 : 1)
      .fill();
    doc.restore();
    doc.lineWidth(1.4).dash(4, { space: 2.5 }).strokeColor('#000000');
    doc.rect(zone.x, zone.y, zone.w, zone.h).stroke();
    doc.undash();
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000');
    const labelW = zone.w - 12;
    const labelH = doc.heightOfString(opts.hideZone.label, { width: labelW, align: 'center' });
    const ly = zone.y + zone.h / 2 - labelH / 2;
    avoid.push({ x: zone.x + 4, y: ly - 3, w: zone.w - 8, h: labelH + 6 });
    if (real) {
      doc
        .rect(zone.x + 4, ly - 3, zone.w - 8, labelH + 6)
        .fillColor('#FFFFFF')
        .fill();
      doc.fillColor('#000000');
    }
    doc.text(opts.hideZone.label, zone.x + 6, ly, { width: labelW, align: 'center' });
  }

  // Pictogramas numerados, sin solapes
  const visible = opts.markers
    .filter((m) => !opts.hideZone || !inBounds(m, opts.hideZone.bounds))
    .map((m) => {
      const [px, py] = project(m.lat, m.lng);
      return { marker: m, x: px, y: py };
    })
    .filter((m) => m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h);

  // Reserva las esquinas con escala, norte y créditos
  avoid.push({ x, y, w: 90, h: 22 }, { x: x + w - 26, y, w: 26, h: 30 });
  if (real && opts.attribution) avoid.push({ x: x + w - 150, y: y + h - 11, w: 150, h: 11 });

  const size = opts.detailed ? MARKER_SIZES.detailed : MARKER_SIZES.overview;
  const placed = placeMarkers(doc, visible, { x, y, w, h }, avoid, size);
  const leaders = placed.filter((l) => Math.hypot(l.x - l.ax, l.y - l.ay) > 0.5);
  // Línea guía hasta el centro del pictograma (el marcador la tapa por encima)
  const pinMid = (l: PlacedMarker) => l.y - size.pinH * 0.55;
  if (real) {
    // Halo blanco bajo las líneas guía para que se lean sobre las calles
    doc.lineWidth(2.4).strokeColor('#FFFFFF');
    for (const l of leaders) doc.moveTo(l.ax, l.ay).lineTo(l.x, pinMid(l)).stroke();
    for (const l of leaders) doc.circle(l.ax, l.ay, 3).fillColor('#FFFFFF').fill();
  }
  doc.lineWidth(real ? 0.9 : 0.7).strokeColor(theme.leader);
  for (const l of leaders) doc.moveTo(l.ax, l.ay).lineTo(l.x, pinMid(l)).stroke();
  for (const l of leaders) doc.circle(l.ax, l.ay, 1.9).fillColor(theme.leader).fill();
  // De arriba abajo, para que el pin de abajo quede delante del número de arriba
  for (const l of [...placed].sort((a, b) => a.y - b.y)) drawMapMarker(doc, l.marker, l.x, l.y, size, theme);

  drawScaleBar(doc, x, y, w, metersPerPt);

  if (real && opts.attribution) {
    doc.font('Helvetica').fontSize(6);
    const aw = doc.widthOfString(opts.attribution);
    doc
      .rect(x + w - aw - 8, y + h - 10, aw + 8, 10)
      .fillColor('#FFFFFF')
      .fill();
    doc.fillColor('#333333');
    doc.text(opts.attribution, x + w - aw - 4, y + h - 8, { lineBreak: false });
  }

  doc.restore();

  // Marco y norte
  doc.save();
  doc.lineWidth(1).strokeColor('#000000').rect(x, y, w, h).stroke();
  const nx = x + w - 14;
  const ny = y + 12;
  if (real) {
    doc
      .rect(nx - 9, ny - 9, 18, 25)
      .fillColor('#FFFFFF')
      .fill();
  }
  doc
    .moveTo(nx, ny - 6)
    .lineTo(nx + 4, ny + 4)
    .lineTo(nx, ny + 2)
    .lineTo(nx - 4, ny + 4)
    .closePath()
    .fillColor('#000000')
    .fill();
  doc
    .font('Helvetica-Bold')
    .fontSize(7)
    .text('N', nx - 5, ny + 5, {
      width: 10,
      align: 'center',
      lineBreak: false,
    });
  doc.restore();
}
