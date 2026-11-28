import fs from 'node:fs';
import path from 'node:path';
import type { ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { CATEGORY_FALLBACK_GLYPH, CATEGORY_PICTOGRAM } from './pdf-copy';
import { PDF_THEME } from './pdf-theme';

type Doc = PDFKit.PDFDocument;

/** Proporciones de los pictogramas de Arrels (PNG 86x96, pin con la punta abajo en el centro). */
export const PIN_ASPECT = 86 / 96;

const pictogramCache = new Map<string, Buffer | null>();

/** Pictogramas rojos de Arrels en public/icons/guide/color. */
function loadPictogram(file: string): Buffer | null {
  if (pictogramCache.has(file)) return pictogramCache.get(file) ?? null;
  let buf: Buffer | null = null;
  try {
    buf = fs.readFileSync(path.join(process.cwd(), 'public', 'icons', 'guide', 'color', file));
  } catch {
    buf = null;
  }
  pictogramCache.set(file, buf);
  return buf;
}

/** Silueta de pin (círculo + punta) dibujada a mano, con la caja (x, y, alto h). */
function drawPinShape(doc: Doc, x: number, y: number, h: number, fill: string): { cx: number; cy: number; r: number } {
  const w = h * PIN_ASPECT;
  const r = w / 2;
  const cx = x + r;
  const cy = y + r;
  doc.circle(cx, cy, r).fillColor(fill).fill();
  doc
    .moveTo(cx - r * 0.55, cy + r * 0.62)
    .lineTo(cx, y + h)
    .lineTo(cx + r * 0.55, cy + r * 0.62)
    .closePath()
    .fillColor(fill)
    .fill();
  return { cx, cy, r };
}

/**
 * Pin con pictograma (86x96) en la caja (x, y, alto h). Sin PNG: pin rojo de Arrels con una letra
 * blanca.
 */
export function drawPin(doc: Doc, file: string | undefined, glyph: string, x: number, y: number, h: number): void {
  const w = h * PIN_ASPECT;
  const img = file ? loadPictogram(file) : null;
  if (img) {
    doc.image(img, x, y, { width: w, height: h });
    return;
  }
  doc.save();
  const { cy, r } = drawPinShape(doc, x, y, h, PDF_THEME.accent);
  const size = r * 1.15;
  doc.font('Helvetica-Bold').fontSize(size).fillColor('#FFFFFF');
  doc.text(glyph, x, cy - size * 0.36, { width: w, align: 'center', lineBreak: false });
  doc.restore();
}

export function drawCategoryPin(doc: Doc, cat: ServiceCategory, x: number, y: number, h: number): void {
  drawPin(doc, CATEGORY_PICTOGRAM[cat], CATEGORY_FALLBACK_GLYPH[cat], x, y, h);
}

/** Pin oscuro con un escudo blanco: Servicios Sociales (SIS, SAIER, CUESB). */
export function drawSocialPin(doc: Doc, x: number, y: number, h: number): void {
  doc.save();
  const { cx, cy, r } = drawPinShape(doc, x, y, h, PDF_THEME.social);
  const s = r * 0.62;
  doc
    .moveTo(cx, cy - s)
    .lineTo(cx + s * 0.85, cy - s * 0.62)
    .lineTo(cx + s * 0.85, cy + s * 0.05)
    .bezierCurveTo(cx + s * 0.85, cy + s * 0.6, cx + s * 0.35, cy + s * 0.9, cx, cy + s * 1.05)
    .bezierCurveTo(cx - s * 0.35, cy + s * 0.9, cx - s * 0.85, cy + s * 0.6, cx - s * 0.85, cy + s * 0.05)
    .lineTo(cx - s * 0.85, cy - s * 0.62)
    .closePath()
    .fillColor('#FFFFFF')
    .fill();
  doc.restore();
}
