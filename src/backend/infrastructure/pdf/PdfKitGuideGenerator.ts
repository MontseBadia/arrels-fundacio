import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { PdfGeneratorPort, PdfGuideRequest } from '@/backend/catalog/domain/ports/PdfGeneratorPort';
import type { PublicCenter, PublicService } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import type { Lang, ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { CATEGORY_ORDER, getPdfCopy, type PdfCopy } from './pdf-copy';
import {
  CENTER_ZONE,
  drawGuideMap,
  drawMapMarker,
  drawMetroSymbol,
  drawNumberBadge,
  fitBounds,
  inBounds,
  type MapMarker,
} from './pdf-map';
import { drawCategoryPin, drawPin } from './pdf-pictograms';
import { PDF_THEME, type PdfTheme } from './pdf-theme';
import { loadBasemap } from './pdf-tiles';
import { clip, formatCompactSchedule, formatDate, formatPhone, pdfSafe, prettyUrl } from './pdf-text';

/* ------------------------------------------------------------------ */
/* Medidas de página (A4 vertical, puntos)                             */
/* ------------------------------------------------------------------ */
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 36;
const TOP_FIRST = 34;
const TOP_NEXT = 58; // deja sitio a la cabecera corrida
const BOTTOM = PAGE_H - 46; // pie de página debajo
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const COL_GAP = 20;
const COL_W = (CONTENT_W - COL_GAP) / 2;

const INK = '#000000';
const DARK = '#222222';
const MID = '#555555';
const LIGHT_RULE = '#BBBBBB';

const BODY = 9;
const LINE_GAP = 1.2;

type Doc = PDFKit.PDFDocument;
type IconKind = 'clock' | 'women' | 'pets' | 'phone' | 'route';

function drawIcon(doc: Doc, kind: IconKind, x: number, y: number): void {
  const s = 9;
  doc.save();
  if (kind === 'women') {
    drawPin(doc, 'mujeres.png', 'M', x, y - 1, 10.5);
  } else if (kind === 'pets') {
    drawPin(doc, 'mascotas.png', 'A', x, y - 1, 10.5);
  } else if (kind === 'clock') {
    const cx = x + s / 2;
    const cy = y + s / 2;
    doc
      .lineWidth(0.9)
      .strokeColor(INK)
      .circle(cx, cy, s / 2 - 0.3)
      .stroke();
    doc
      .lineWidth(0.9)
      .moveTo(cx, cy)
      .lineTo(cx, cy - 2.6)
      .moveTo(cx, cy)
      .lineTo(cx + 2, cy + 0.6)
      .stroke();
  } else if (kind === 'phone') {
    doc
      .lineWidth(0.9)
      .strokeColor(INK)
      .roundedRect(x + 1.8, y, s - 3.6, s, 1.2)
      .stroke();
    doc
      .moveTo(x + 3.6, y + s - 1.8)
      .lineTo(x + s - 3.6, y + s - 1.8)
      .stroke();
  } else if (kind === 'route') {
    doc
      .circle(x + s / 2, y + s / 2 - 1, 2.6)
      .lineWidth(0.9)
      .strokeColor(INK)
      .stroke();
    doc
      .moveTo(x + s / 2 - 2.4, y + s / 2)
      .lineTo(x + s / 2, y + s)
      .lineTo(x + s / 2 + 2.4, y + s / 2)
      .stroke();
  }
  doc.restore();
}

function drawArrelsMark(doc: Doc, x: number, y: number, size: number, color = INK): void {
  const scale = size / 40;
  doc.save();
  doc.translate(x, y);
  doc.scale(scale);
  doc.strokeColor(color).lineCap('round').lineJoin('round');
  doc.lineWidth(3.4).moveTo(5, 20).lineTo(20, 6).lineTo(35, 20).stroke();
  doc.lineWidth(2.8).moveTo(20, 13).lineTo(20, 35).stroke();
  doc
    .moveTo(11, 24)
    .bezierCurveTo(11, 19.5, 16, 17.5, 20, 22)
    .bezierCurveTo(24, 17.5, 29, 19.5, 29, 24)
    .stroke();
  doc.moveTo(13, 34).bezierCurveTo(15, 29.5, 25, 29.5, 27, 34).stroke();
  doc.restore();
}

/* ------------------------------------------------------------------ */
/* Bloques de texto medibles                                            */
/* ------------------------------------------------------------------ */
interface TextLine {
  text: string;
  font: 'Helvetica' | 'Helvetica-Bold' | 'Helvetica-Oblique';
  size: number;
  color: string;
  maxLines: number;
  icon?: IconKind;
  gapBefore?: number;
}

function lineBoxHeight(doc: Doc, line: TextLine, width: number): number {
  doc.font(line.font).fontSize(line.size);
  const opts = { width, lineGap: LINE_GAP };
  const one = doc.heightOfString('Xg', opts);
  const full = doc.heightOfString(line.text, opts);
  return Math.min(full, one * line.maxLines + 0.1);
}

function renderLine(
  doc: Doc,
  line: TextLine,
  x: number,
  y: number,
  width: number,
  draw: boolean,
  theme: PdfTheme = PDF_THEME,
): number {
  const iconW = line.icon ? 13 : 0;
  const h = lineBoxHeight(doc, line, width - iconW);
  if (draw) {
    if (line.icon) drawIcon(doc, line.icon, x, y + 0.3);
    doc.font(line.font).fontSize(line.size).fillColor(line.color);
    doc.text(line.text, x + iconW, y, {
      width: width - iconW,
      height: h + 0.5,
      ellipsis: true,
      lineGap: LINE_GAP,
    });
  }
  return h;
}

/* ------------------------------------------------------------------ */
/* Contenido de cada ficha                                              */
/* ------------------------------------------------------------------ */
function serviceLabel(service: PublicService): string {
  const parts = [service.name, ...service.subServices].map((p) => pdfSafe(p)).filter(Boolean);
  const unique = [...new Set(parts)];
  return clip(unique.join(', '), 90);
}

function accessLine(services: PublicService[], copy: PdfCopy): string {
  const parts = new Set<string>();
  for (const s of services) {
    parts.add(copy.appointment[s.appointmentPolicy]);
    if (s.healthCardRequired === true) parts.add(copy.healthCard);
    if (s.waitingList === true) parts.add(copy.waitingList);
  }
  // Solo notas cortas: una frase cortada a medias confunde más de lo que ayuda
  const note = services
    .map((s) => pdfSafe(s.appointmentNotes || s.documentationNotes))
    .find((n) => n && n.length <= 48);
  const base = [...parts].join(' · ');
  return note ? `${base} · ${note}` : base;
}

function buildEntryLines(center: PublicCenter, services: PublicService[], copy: PdfCopy): TextLine[] {
  const lines: TextLine[] = [];
  const district = getDistrictName(center.district);
  lines.push({
    text: `${pdfSafe(center.address)} · ${district}`,
    font: 'Helvetica',
    size: BODY,
    color: DARK,
    maxLines: 2,
  });
  if (center.publicTransport) {
    lines.push({
      text: `${copy.transport} ${clip(pdfSafe(center.publicTransport), 80)}`,
      font: 'Helvetica',
      size: BODY,
      color: MID,
      maxLines: 1,
    });
  }

  const multi = services.length > 1;
  for (const s of services) {
    const sched = formatCompactSchedule(s.schedule, copy, multi ? 70 : 90);
    const label = multi ? serviceLabel(s) : '';
    lines.push({
      text: label ? `${label}: ${sched}` : sched,
      font: 'Helvetica-Bold',
      size: BODY,
      color: INK,
      maxLines: multi ? 3 : 2,
      icon: 'clock',
      gapBefore: 1.5,
    });
  }
  if (!multi) {
    const offer = serviceLabel(services[0]);
    const note = pdfSafe(services[0].publicNotes);
    const text = [offer, note].filter(Boolean).join(' · ');
    if (text) {
      lines.push({
        text: clip(text, 90),
        font: 'Helvetica-Oblique',
        size: BODY,
        color: DARK,
        maxLines: 1,
      });
    }
  }

  for (const s of services) {
    if (s.locations && s.locations.length > 0) {
      const locs = s.locations
        .map((l) => pdfSafe(`${l.label ? `${l.label}: ` : ''}${l.address}`))
        .filter(Boolean)
        .join(' | ');
      lines.push({
        text: `${copy.itinerant} ${clip(locs, 160)}`,
        font: 'Helvetica',
        size: BODY,
        color: DARK,
        maxLines: 3,
        icon: 'route',
      });
      break;
    }
  }

  const women = services.find((s) => s.womenPolicy !== 'none');
  if (women && women.womenPolicy !== 'none') {
    let text = copy.women[women.womenPolicy];
    if (women.womenSchedule && (women.womenSchedule.slots?.length || women.womenSchedule.is24h)) {
      text += `: ${formatCompactSchedule(women.womenSchedule, copy, 60)}`;
    } else if (women.womenNotes) {
      text += ` (${clip(pdfSafe(women.womenNotes), 70)})`;
    }
    lines.push({
      text,
      font: 'Helvetica',
      size: BODY,
      color: INK,
      maxLines: 2,
      icon: 'women',
    });
  }

  const pets = services.find((s) => s.petPolicy !== 'not_allowed');
  if (pets) {
    let text = copy.pets[pets.petPolicy];
    if (pets.petNotes) text += ` (${clip(pdfSafe(pets.petNotes), 60)})`;
    lines.push({
      text,
      font: 'Helvetica',
      size: BODY,
      color: INK,
      maxLines: 2,
      icon: 'pets',
    });
  }

  const phone = formatPhone(center.publicPhone);
  const access = accessLine(services, copy);
  lines.push({
    text: phone ? `${copy.phone} ${phone} · ${access}` : access,
    font: 'Helvetica',
    size: BODY,
    color: DARK,
    maxLines: 1,
    icon: phone ? 'phone' : undefined,
  });

  return lines;
}

const BADGE_COL = 24;

function renderEntry(
  doc: Doc,
  num: number,
  center: PublicCenter,
  lines: TextLine[],
  x: number,
  y: number,
  width: number,
  draw: boolean,
  theme: PdfTheme = PDF_THEME,
): number {
  const textX = x + BADGE_COL;
  const textW = width - BADGE_COL;
  const nameLine: TextLine = {
    text: pdfSafe(center.name),
    font: 'Helvetica-Bold',
    size: 10.5,
    color: INK,
    maxLines: 2,
  };
  let cy = y;
  if (draw) drawNumberBadge(doc, num, x + 9, y + 6.2, num >= 100 ? 9.4 : 8.6, 1, theme.marker);
  cy += renderLine(doc, nameLine, textX, cy, textW, draw, theme) + 1;
  for (const line of lines) {
    cy += line.gapBefore ?? 0;
    cy += renderLine(doc, line, textX, cy, textW, draw, theme) + 0.6;
  }
  return Math.max(cy - y, 20);
}

/* ------------------------------------------------------------------ */
/* Flujo a dos columnas                                                 */
/* ------------------------------------------------------------------ */
class ColumnFlow {
  col = 0;
  y: number;
  top: number;
  private pageTops = new Map<number, { top: number; bottom: number[] }>();

  constructor(
    private readonly doc: Doc,
    top: number,
    private readonly onNewColumn: () => void,
  ) {
    this.top = top;
    this.y = top;
    this.track();
  }

  get x(): number {
    return MARGIN_X + this.col * (COL_W + COL_GAP);
  }

  get page(): number {
    const r = this.doc.bufferedPageRange();
    return r.start + r.count - 1;
  }

  private track(): void {
    const entry = this.pageTops.get(this.page) ?? {
      top: this.top,
      bottom: [this.top, this.top],
    };
    entry.bottom[this.col] = Math.max(entry.bottom[this.col] ?? this.top, this.y);
    this.pageTops.set(this.page, entry);
  }

  advance(h: number): void {
    this.y += h;
    this.track();
  }

  fits(h: number): boolean {
    return this.y + h <= BOTTOM;
  }

  nextColumn(): void {
    if (this.col === 0) {
      this.col = 1;
      this.y = this.top;
    } else {
      this.doc.addPage();
      this.col = 0;
      this.top = TOP_NEXT;
      this.y = TOP_NEXT;
    }
    this.track();
    this.onNewColumn();
  }

  ensure(h: number): void {
    if (!this.fits(h)) this.nextColumn();
  }

  /** Línea vertical fina entre columnas, solo donde hay contenido en la derecha. */
  drawSeparators(): void {
    const current = this.page;
    for (const [page, info] of this.pageTops) {
      const rightBottom = info.bottom[1] ?? info.top;
      if (rightBottom <= info.top + 2) continue;
      this.doc.switchToPage(page);
      const lx = MARGIN_X + COL_W + COL_GAP / 2;
      this.doc.save();
      this.doc
        .lineWidth(0.5)
        .strokeColor(LIGHT_RULE)
        .moveTo(lx, info.top)
        .lineTo(lx, Math.max(rightBottom, info.bottom[0]))
        .stroke();
      this.doc.restore();
    }
    this.doc.switchToPage(current);
  }
}

/* ------------------------------------------------------------------ */
/* Bloques de página                                                    */
/* ------------------------------------------------------------------ */
function drawSectionTitle(doc: Doc, theme: PdfTheme, text: string, y: number, sub?: string): number {
  doc.font('Helvetica-Bold').fontSize(14).fillColor(INK);
  doc.text(text, MARGIN_X, y, { width: CONTENT_W, lineBreak: false });
  let ny = y + 18;
  if (sub) {
    doc.font('Helvetica').fontSize(BODY).fillColor(MID);
    doc.text(sub, MARGIN_X, ny - 1, { width: CONTENT_W });
    ny = doc.y + 2;
  }
  doc
    .lineWidth(1.6)
    .strokeColor(theme.accent)
    .moveTo(MARGIN_X, ny)
    .lineTo(MARGIN_X + CONTENT_W, ny)
    .stroke();
  return ny + 10;
}

interface HeaderInfo {
  copy: PdfCopy;
  generatedAt: Date;
  qr: Buffer;
  guideUrl: string;
  summary: string;
  theme: PdfTheme;
}

function drawCoverHeader(doc: Doc, info: HeaderInfo): number {
  const { copy, theme } = info;
  const top = TOP_FIRST;
  const qrSize = 84;
  const qrX = MARGIN_X + CONTENT_W - qrSize;
  const textW = CONTENT_W - qrSize - 20;

  drawArrelsMark(doc, MARGIN_X, top, 30, theme.accent);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(theme.accent);
  doc.text(copy.brand.toUpperCase(), MARGIN_X + 36, top + 5, {
    characterSpacing: 1.2,
    lineBreak: false,
  });
  doc.font('Helvetica').fontSize(8.5).fillColor(MID);
  doc.text(copy.slogan, MARGIN_X + 36, top + 18, { lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(23).fillColor(INK);
  doc.text(copy.title, MARGIN_X, top + 42, { width: textW });
  let y = doc.y + 3;
  doc.font('Helvetica').fontSize(10.5).fillColor(DARK);
  doc.text(copy.subtitle, MARGIN_X, y, { width: textW });
  y = doc.y + 5;
  doc.font('Helvetica-Bold').fontSize(BODY).fillColor(INK);
  const meta = `${copy.generatedOn} ${formatDate(info.generatedAt, copy.locale)}`;
  doc.text(meta, MARGIN_X, y, { continued: true });
  doc.font('Helvetica').fillColor(DARK).text(`   ·   ${copy.thisCopy}: ${info.summary}`, { width: textW });
  const textBottom = doc.y;

  // QR
  doc.image(info.qr, qrX, top, { width: qrSize, height: qrSize });
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(INK);
  doc.text(copy.qrTitle, qrX - 14, top + qrSize + 2, {
    width: qrSize + 28,
    align: 'center',
  });
  doc.font('Helvetica').fontSize(7).fillColor(MID);
  doc.text(copy.qrHint, qrX - 14, doc.y, {
    width: qrSize + 28,
    align: 'center',
  });
  doc.text(prettyUrl(info.guideUrl), qrX - 20, doc.y, {
    width: qrSize + 40,
    align: 'center',
  });
  const qrBottom = doc.y;

  y = Math.max(textBottom, qrBottom) + 8;
  doc
    .lineWidth(2)
    .strokeColor(theme.accent)
    .moveTo(MARGIN_X, y)
    .lineTo(MARGIN_X + CONTENT_W, y)
    .stroke();
  y += 10;

  // Cómo usar la guía: 3 pasos en fila
  doc.font('Helvetica-Bold').fontSize(10).fillColor(INK);
  doc.text(copy.howTitle, MARGIN_X, y, { lineBreak: false });
  y += 15;
  const stepW = (CONTENT_W - 2 * 14) / 3;
  let stepsBottom = y;
  copy.howSteps.forEach((step, i) => {
    const sx = MARGIN_X + i * (stepW + 14);
    doc.save();
    doc.circle(sx + 8, y + 7, 7.5).fillColor(theme.accent).fill();
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#FFFFFF');
    doc.text(String(i + 1), sx, y + 3.5, {
      width: 16,
      align: 'center',
      lineBreak: false,
    });
    doc.restore();
    doc.font('Helvetica').fontSize(BODY).fillColor(INK);
    doc.text(step, sx + 21, y, { width: stepW - 21, lineGap: LINE_GAP });
    stepsBottom = Math.max(stepsBottom, doc.y);
  });
  return stepsBottom + 10;
}

const LEGEND_MARKER = { pinH: 13, badgeH: 8, fontSize: 6.2 };
/** Alto de la fila de leyenda bajo cada mapa (el marcador de ejemplo es pin + número). */
const LEGEND_ROW_H = 21;

function drawMapLegend(
  doc: Doc,
  theme: PdfTheme,
  copy: PdfCopy,
  y: number,
  withMetro: boolean,
  unmapped: number,
  sampleCategory: ServiceCategory = 'alimentacion',
): number {
  // Todo en una fila: si el texto no cabe (idioma, metro), se reduce un poco el cuerpo de letra
  doc.font('Helvetica').fontSize(8.5);
  const texts = [copy.legendNumber, ...(withMetro ? [copy.legendMetro] : []), copy.iconsLegend.women, copy.iconsLegend.pets];
  const needed = texts.reduce((sum, t) => sum + doc.widthOfString(t), 0) + 17 + 13 + 13 + (withMetro ? 11 : 0) + 16 * 3;
  const fs = Math.max(7, Math.min(8.5, (8.5 * (CONTENT_W - 60)) / (needed - 60)));
  const gap = fs < 8.5 ? 12 : 16;

  let x = MARGIN_X;
  const ty = y + 4.5 + (8.5 - fs) * 0.4; // texto centrado con el marcador de ejemplo
  // Pictograma real con su número, como en el mapa (punta del pin = ubicación)
  drawMapMarker(doc, { num: 7, category: sampleCategory }, x + 7, y + 13, LEGEND_MARKER, theme);
  doc.font('Helvetica').fontSize(fs).fillColor(INK);
  doc.text(copy.legendNumber, x + 17, ty, { lineBreak: false });
  x += 17 + doc.widthOfString(copy.legendNumber) + gap;
  if (withMetro) {
    drawMetroSymbol(doc, x + 4, ty + 4, 7);
    doc.font('Helvetica').fontSize(fs).fillColor(INK);
    doc.text(copy.legendMetro, x + 11, ty, { lineBreak: false });
    x += 11 + doc.widthOfString(copy.legendMetro) + gap;
  }
  drawIcon(doc, 'women', x, ty - 1);
  doc.font('Helvetica').fontSize(fs).fillColor(INK);
  doc.text(copy.iconsLegend.women, x + 13, ty, { lineBreak: false });
  x += 13 + doc.widthOfString(copy.iconsLegend.women) + gap;
  drawIcon(doc, 'pets', x, ty - 1);
  doc.text(copy.iconsLegend.pets, x + 13, ty, { lineBreak: false });
  let ny = y + LEGEND_ROW_H;
  if (unmapped > 0) {
    doc.font('Helvetica-Oblique').fontSize(8).fillColor(MID);
    doc.text(copy.noCoords(unmapped), MARGIN_X, ny, { lineBreak: false });
    ny += 11;
  }
  return ny;
}

function drawEmergencyStrip(doc: Doc, theme: PdfTheme, copy: PdfCopy, y: number): number {
  const h = 34;
  doc.save();
  doc.rect(MARGIN_X, y, CONTENT_W, h).fillColor(theme.soft).fill();
  doc.lineWidth(2).strokeColor(theme.stripBorder).rect(MARGIN_X, y, CONTENT_W, h).stroke();
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK);
  doc.text(copy.emergencyLabel, MARGIN_X + 12, y + 11.5, { lineBreak: false });
  const labelW = doc.widthOfString(copy.emergencyLabel);
  doc.font('Helvetica-Bold').fontSize(19).fillColor(theme.accent);
  doc.text('900 703 030', MARGIN_X + 22 + labelW, y + 8, { lineBreak: false });
  doc.font('Helvetica').fontSize(10).fillColor(DARK);
  doc.text(copy.emergencyOther, MARGIN_X, y + 12, {
    width: CONTENT_W - 12,
    align: 'right',
    lineBreak: false,
  });
  doc.restore();
  return y + h;
}

const SOCIAL_ORDER = ['CUESB', 'SIS', 'SAIER'];
const SOCIAL_PAD = 12;
const SOCIAL_INNER_W = CONTENT_W - SOCIAL_PAD * 2;
const SOCIAL_COL_W = (SOCIAL_INNER_W - 18) / 2;
const SOCIAL_HOTLINE_H = 32;

function socialEntryLines(center: PublicCenter, copy: PdfCopy): TextLine[] {
  const lines: TextLine[] = [];
  const block = center.socialServicesBlock;
  lines.push({
    text: `${pdfSafe(center.address)} · ${getDistrictName(center.district)}`,
    font: 'Helvetica',
    size: BODY,
    color: DARK,
    maxLines: 1,
  });
  if (center.publicTransport) {
    lines.push({
      text: `${copy.transport} ${clip(pdfSafe(center.publicTransport), 70)}`,
      font: 'Helvetica',
      size: BODY,
      color: MID,
      maxLines: 1,
    });
  }
  const phone = formatPhone(center.publicPhone) || (block === 'CUESB' ? '900 703 030' : '');
  const schedules = [...new Set(center.services.map((s) => formatCompactSchedule(s.schedule, copy, 70)))];
  const sched = schedules.length > 0 ? clip(schedules.join(' · '), 90) : copy.askSchedule;
  lines.push({
    text: phone ? `${copy.phone} ${phone} · ${sched}` : sched,
    font: 'Helvetica',
    size: BODY,
    color: INK,
    maxLines: 2,
    icon: phone ? 'phone' : 'clock',
  });
  return lines;
}

function drawTag(doc: Doc, tag: string, x: number, y: number, draw: boolean, fill = INK): number {
  doc.font('Helvetica-Bold').fontSize(7.5);
  const tagW = doc.widthOfString(tag) + 8;
  if (draw) {
    doc.save();
    doc
      .rect(x, y + 0.5, tagW, 11)
      .fillColor(fill)
      .fill();
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF');
    doc.text(tag, x, y + 2.6, { width: tagW, align: 'center', lineBreak: false });
    doc.restore();
  }
  return tagW;
}

function renderSocialEntry(
  doc: Doc,
  center: PublicCenter,
  copy: PdfCopy,
  x: number,
  y: number,
  w: number,
  draw: boolean,
  theme: PdfTheme = PDF_THEME,
): number {
  const tag = center.socialServicesBlock === 'none' ? '' : center.socialServicesBlock;
  const tagW = tag ? drawTag(doc, tag, x, y, draw, theme.social) + 5 : 0;
  let cy = y;
  cy +=
    renderLine(
      doc,
      { text: pdfSafe(center.name), font: 'Helvetica-Bold', size: 10, color: INK, maxLines: 2 },
      x + tagW,
      cy,
      w - tagW,
      draw,
      theme,
    ) + 1.5;
  for (const line of socialEntryLines(center, copy)) {
    cy += renderLine(doc, line, x, cy, w, draw, theme) + 0.8;
  }
  return cy - y;
}

interface SocialLayout {
  rows: Array<{ items: PublicCenter[]; h: number }>;
  headH: number;
  introH: number;
  totalH: number;
}

function sortSocial(social: PublicCenter[]): PublicCenter[] {
  return [...social].sort((a, b) => {
    const ia = SOCIAL_ORDER.indexOf(a.socialServicesBlock);
    const ib = SOCIAL_ORDER.indexOf(b.socialServicesBlock);
    return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib) || a.name.localeCompare(b.name);
  });
}

function measureSocialBlock(doc: Doc, social: PublicCenter[], copy: PdfCopy): SocialLayout {
  const sorted = sortSocial(social);
  const rows: SocialLayout['rows'] = [];
  for (let i = 0; i < sorted.length; i += 2) {
    const items = sorted.slice(i, i + 2);
    const h = Math.max(...items.map((c) => renderSocialEntry(doc, c, copy, 0, 0, SOCIAL_COL_W, false)));
    rows.push({ items, h });
  }
  doc.font('Helvetica').fontSize(BODY);
  const introH = doc.heightOfString(copy.socialIntro, { width: SOCIAL_INNER_W });
  const fallbackH = social.length === 0 ? 30 : 0;
  const headH = SOCIAL_PAD + 20 + introH + 6 + 16 + 8 + SOCIAL_HOTLINE_H + 12 + fallbackH;
  const rowsH = rows.reduce((s, r) => s + r.h + 9, 0);
  return { rows, headH, introH, totalH: headH + rowsH + 2 };
}

function drawSocialBlock(
  doc: Doc,
  theme: PdfTheme,
  social: PublicCenter[],
  copy: PdfCopy,
  startY: number,
): number {
  const layout = measureSocialBlock(doc, social, copy);
  const left = MARGIN_X + SOCIAL_PAD;

  let y = startY;
  if (y + Math.min(layout.totalH, layout.headH + (layout.rows[0]?.h ?? 0) + 20) > BOTTOM) {
    doc.addPage();
    y = TOP_NEXT;
  }

  let boxTop = y;
  let cy = y + SOCIAL_PAD;
  // Cabecera con fondo suave: título, explicación, siglas y teléfono 24 h
  const headBottom = cy + 20 + layout.introH + 6 + 16 + 8 + SOCIAL_HOTLINE_H + 10;
  doc.save();
  doc.rect(MARGIN_X, boxTop, CONTENT_W, headBottom - boxTop).fillColor(theme.soft).fill();
  doc.restore();
  doc.font('Helvetica-Bold').fontSize(14).fillColor(INK);
  doc.text(copy.socialTitle, left, cy, { width: SOCIAL_INNER_W, lineBreak: false });
  cy += 20;
  doc.font('Helvetica').fontSize(BODY).fillColor(DARK);
  doc.text(copy.socialIntro, left, cy, { width: SOCIAL_INNER_W });
  cy = doc.y + 6;

  // Qué es cada servicio: CUESB · SIS · SAIER
  let tx = left;
  for (const key of SOCIAL_ORDER as Array<'CUESB' | 'SIS' | 'SAIER'>) {
    const tagW = drawTag(doc, key, tx, cy, true, theme.social);
    doc.font('Helvetica').fontSize(BODY).fillColor(INK);
    const desc = copy.socialDescriptions[key];
    doc.text(desc, tx + tagW + 4, cy + 1.5, { lineBreak: false });
    tx += tagW + 4 + doc.widthOfString(desc) + 14;
  }
  cy += 16 + 8;

  // Teléfono 24 h, siempre presente
  doc.save();
  doc.rect(left, cy, SOCIAL_INNER_W, SOCIAL_HOTLINE_H).fillColor('#FFFFFF').fill();
  doc.lineWidth(1.2).strokeColor(theme.accent).rect(left, cy, SOCIAL_INNER_W, SOCIAL_HOTLINE_H).stroke();
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(INK);
  doc.text(copy.emergencyLabel, left + 10, cy + 11, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(18).fillColor(theme.accent);
  doc.text('900 703 030', left, cy + 8, { width: SOCIAL_INNER_W - 10, align: 'right', lineBreak: false });
  doc.restore();
  cy += SOCIAL_HOTLINE_H + 12;

  if (social.length === 0) {
    doc.font('Helvetica').fontSize(BODY).fillColor(INK);
    doc.text(copy.socialFallbackSisSaier, left, cy, { width: SOCIAL_INNER_W });
    cy = doc.y + 8;
  }

  for (const row of layout.rows) {
    if (cy + row.h > BOTTOM - SOCIAL_PAD) {
      doc
        .lineWidth(2)
        .strokeColor(theme.social)
        .rect(MARGIN_X, boxTop, CONTENT_W, cy - boxTop)
        .stroke();
      doc.addPage();
      boxTop = TOP_NEXT;
      cy = TOP_NEXT + SOCIAL_PAD;
    }
    row.items.forEach((c, i) => {
      renderSocialEntry(doc, c, copy, left + i * (SOCIAL_COL_W + 18), cy, SOCIAL_COL_W, true, theme);
    });
    cy += row.h + 9;
  }
  const boxBottom = cy;
  doc
    .lineWidth(2)
    .strokeColor(theme.social)
    .rect(MARGIN_X, boxTop, CONTENT_W, boxBottom - boxTop)
    .stroke();
  return boxBottom + 18;
}

/* ------------------------------------------------------------------ */
/* Generador                                                            */
/* ------------------------------------------------------------------ */
interface CategoryGroup {
  category: ServiceCategory;
  entries: Array<{
    num: number;
    center: PublicCenter;
    services: PublicService[];
  }>;
}

function groupByCategory(
  centers: PublicCenter[],
  numbers: Map<string, number>,
  only?: ServiceCategory[],
): CategoryGroup[] {
  const allowed = only && only.length > 0 ? new Set(only) : null;
  const groups: CategoryGroup[] = [];
  for (const category of CATEGORY_ORDER) {
    if (allowed && !allowed.has(category)) continue;
    const entries = centers
      .map((center) => ({
        num: numbers.get(center.id) ?? 0,
        center,
        services: center.services.filter((s) => s.category === category),
      }))
      .filter((e) => e.services.length > 0)
      .sort((a, b) => a.num - b.num);
    if (entries.length > 0) groups.push({ category, entries });
  }
  return groups;
}

/**
 * Adaptador de infraestructura que genera la guía imprimible (en color) con PDFKit + QRCode:
 * portada con mapa numerado y QR, bloque fijo de Servicios Sociales, lugares agrupados por tema
 * a dos columnas e índice por número.
 */
export class PdfKitGuideGenerator implements PdfGeneratorPort {
  async generateGuidePdf(request: PdfGuideRequest): Promise<Buffer> {
    const lang: Lang = request.lang ?? 'es';
    const copy = getPdfCopy(lang);
    const theme = PDF_THEME;
    const guideUrl = request.guideUrl || 'https://www.arrelsfundacio.org/es/guia-practica/';

    const qr = await QRCode.toBuffer(guideUrl, {
      type: 'png',
      width: 360,
      margin: 0,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    });

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: TOP_FIRST, bottom: 0, left: MARGIN_X, right: MARGIN_X },
      bufferPages: true,
      compress: false,
      info: {
        Title: `${copy.title} · ${copy.brand}`,
        Author: copy.brand,
        Subject: copy.docSubject,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    const centers = request.centers;
    const numbers = new Map<string, number>();
    centers.forEach((c, i) => numbers.set(c.id, i + 1));

    const markers: MapMarker[] = [];
    let unmapped = 0;
    for (const c of centers) {
      if (typeof c.latitude === 'number' && typeof c.longitude === 'number') {
        markers.push({
          num: numbers.get(c.id)!,
          lat: c.latitude,
          lng: c.longitude,
          category: mainCategory(c, request.categories),
          social: c.socialServicesBlock !== 'none',
        });
      } else {
        unmapped++;
      }
    }

    const summary = `${pdfSafe(request.filterSummary) || ''}${request.filterSummary ? ' · ' : ''}${copy.places(centers.length)}`;

    // ---------- Página 1: portada + mapa general ----------
    let y = drawCoverHeader(doc, {
      copy,
      generatedAt: request.generatedAt,
      qr,
      guideUrl,
      summary,
      theme,
    });

    // Pictograma de ejemplo en la leyenda: el del tema filtrado, si lo hay
    const legendCategory = request.categories?.[0] ?? 'alimentacion';
    const inZone = markers.filter((m) => inBounds(m, CENTER_ZONE));
    const useInset = inZone.length >= 10 && inZone.length < markers.length;
    const overviewBounds = fitBounds(useInset ? [...markers, ...cornerPoints()] : markers, 0.02, 0.06);
    const overviewSpan = overviewBounds.maxLat - overviewBounds.minLat;

    doc.font('Helvetica-Bold').fontSize(12).fillColor(INK);
    doc.text(copy.mapTitle, MARGIN_X, y, { lineBreak: false });
    y += 17;
    const legendH = LEGEND_ROW_H + (unmapped > 0 ? 11 : 0);
    const stripH = 34;
    const mapH = Math.max(260, BOTTOM - y - legendH - 10 - stripH - 4);
    const overviewDetailed = !useInset && overviewSpan < 0.05;
    const overviewBase = await loadBasemap(
      overviewBounds,
      MARGIN_X,
      y,
      CONTENT_W,
      mapH,
      overviewDetailed ? 'streets' : 'overview',
    );
    drawGuideMap(doc, MARGIN_X, y, CONTENT_W, mapH, {
      bounds: overviewBounds,
      markers,
      detailed: overviewDetailed,
      hideZone: useInset ? { bounds: CENTER_ZONE, label: copy.insetBoxLabel(2) } : undefined,
      seaLabel: copy.sea,
      basemap: overviewBase,
      attribution: copy.mapAttribution,
      theme,
    });
    y += mapH + 6;
    // El símbolo de metro solo existe en el esquema vectorial (el mapa real ya trae el suyo)
    y = drawMapLegend(doc, theme, copy, y, overviewDetailed && !overviewBase, unmapped, legendCategory);
    drawEmergencyStrip(doc, theme, copy, BOTTOM - stripH);

    // ---------- Página 2: mapa ampliado del centro (si hace falta) ----------
    doc.addPage();
    y = TOP_NEXT;
    if (useInset) {
      doc.font('Helvetica-Bold').fontSize(12).fillColor(INK);
      doc.text(copy.insetTitle, MARGIN_X, y, { lineBreak: false });
      y += 17;
      const socialH = measureSocialBlock(doc, request.socialServices, copy).totalH;
      const insetH = Math.max(340, Math.min(560, BOTTOM - y - 6 - LEGEND_ROW_H - 8 - socialH));
      const insetBounds = fitBounds(inZone, 0.02, 0.04);
      const insetBase = await loadBasemap(insetBounds, MARGIN_X, y, CONTENT_W, insetH, 'streets');
      drawGuideMap(doc, MARGIN_X, y, CONTENT_W, insetH, {
        bounds: insetBounds,
        markers: inZone,
        detailed: true,
        basemap: insetBase,
        attribution: copy.mapAttribution,
        theme,
      });
      y += insetH + 6;
      y = drawMapLegend(doc, theme, copy, y, !insetBase, 0, legendCategory) + 8;
    }

    // ---------- Servicios Sociales (siempre) ----------
    y = drawSocialBlock(doc, theme, request.socialServices, copy, y);

    // ---------- Lugares por tema (2 columnas) ----------
    const groups = groupByCategory(centers, numbers, request.categories);
    const pagesByCenter = new Map<number, Set<number>>();

    if (y + 120 > BOTTOM) {
      doc.addPage();
      y = TOP_NEXT;
    }
    y = drawSectionTitle(doc, theme, `${copy.resourcesTitle} (${centers.length})`, y);

    if (groups.length === 0) {
      doc.save();
      doc.lineWidth(1).strokeColor(MID).rect(MARGIN_X, y, CONTENT_W, 40).stroke();
      doc.font('Helvetica').fontSize(10).fillColor(INK);
      doc.text(copy.noResources, MARGIN_X + 12, y + 10, {
        width: CONTENT_W - 24,
      });
      doc.restore();
    } else {
      let activeCategory: ServiceCategory | null = null;
      let continued = false;
      const flow: ColumnFlow = new ColumnFlow(doc, y, () => {
        continued = true;
      });

      const drawCategoryHeader = (cat: ServiceCategory, count: number) => {
        const x = flow.x;
        drawCategoryPin(doc, cat, x, flow.y, 26);
        doc.font('Helvetica-Bold').fontSize(13).fillColor(theme.accent);
        doc.text(copy.categories[cat], x + 30, flow.y + 7, {
          width: COL_W - 70,
          lineBreak: false,
          ellipsis: true,
        });
        doc.font('Helvetica').fontSize(BODY).fillColor(MID);
        doc.text(String(count), x, flow.y + 9, {
          width: COL_W,
          align: 'right',
          lineBreak: false,
        });
        const ly = flow.y + 29;
        doc
          .lineWidth(1.4)
          .strokeColor(theme.accent)
          .moveTo(x, ly)
          .lineTo(x + COL_W, ly)
          .stroke();
        flow.advance(37);
      };
      const drawContinuedHeader = (cat: ServiceCategory) => {
        const x = flow.x;
        drawCategoryPin(doc, cat, x, flow.y, 15);
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(MID);
        doc.text(`${copy.categories[cat]} ${copy.continued}`, x + 18, flow.y + 3, {
          width: COL_W - 18,
          lineBreak: false,
        });
        doc
          .lineWidth(0.6)
          .strokeColor(MID)
          .moveTo(x, flow.y + 18)
          .lineTo(x + COL_W, flow.y + 18)
          .stroke();
        flow.advance(25);
      };

      for (const group of groups) {
        activeCategory = group.category;
        group.entries.forEach((entry, idx) => {
          const lines = buildEntryLines(entry.center, entry.services, copy);
          const h = renderEntry(doc, entry.num, entry.center, lines, 0, 0, COL_W, false);
          const sep = 13;
          if (idx === 0) {
            flow.ensure(37 + h);
            continued = false;
            drawCategoryHeader(group.category, group.entries.length);
          } else {
            continued = false;
            flow.ensure(h + sep);
            if (continued && activeCategory) {
              drawContinuedHeader(activeCategory);
            } else {
              const ly = flow.y + 5.5;
              doc
                .lineWidth(0.5)
                .strokeColor(LIGHT_RULE)
                .moveTo(flow.x + BADGE_COL, ly)
                .lineTo(flow.x + COL_W, ly)
                .stroke();
              flow.advance(sep - 1);
            }
          }
          renderEntry(doc, entry.num, entry.center, lines, flow.x, flow.y, COL_W, true, theme);
          flow.advance(h + 2);
          const set = pagesByCenter.get(entry.num) ?? new Set<number>();
          set.add(flow.page + 1);
          pagesByCenter.set(entry.num, set);
        });
        flow.advance(12);
      }
      flow.drawSeparators();

      // ---------- Índice por número (solo si hay suficientes lugares) ----------
      if (centers.length >= 12) {
        doc.addPage();
        let iy = drawSectionTitle(doc, theme, copy.indexTitle, TOP_NEXT, copy.indexHint);
        const indexFlow = new ColumnFlow(doc, iy, () => undefined);
        for (const c of centers) {
          const num = numbers.get(c.id)!;
          const pages = [...(pagesByCenter.get(num) ?? [])].sort((a, b) => a - b);
          if (pages.length === 0) continue;
          const pagesText = `${copy.page} ${pages.join(', ')}`;
          doc.font('Helvetica').fontSize(BODY);
          const pagesW = doc.widthOfString(pagesText);
          const nameW = COL_W - BADGE_COL - pagesW - 8;
          doc.font('Helvetica').fontSize(BODY);
          const nameH = Math.min(doc.heightOfString(pdfSafe(c.name), { width: nameW }), 24);
          const rowH = Math.max(16.5, nameH + 4.5);
          indexFlow.ensure(rowH);
          const x = indexFlow.x;
          iy = indexFlow.y;
          drawNumberBadge(doc, num, x + 9, iy + 6, num >= 100 ? 7.6 : 6.9, 1, theme.marker);
          doc.font('Helvetica').fontSize(BODY).fillColor(INK);
          doc.text(pdfSafe(c.name), x + BADGE_COL, iy + 1, {
            width: nameW,
            height: nameH + 1,
            ellipsis: true,
          });
          doc.font('Helvetica').fontSize(BODY).fillColor(MID);
          doc.text(pagesText, x, iy + 1, {
            width: COL_W,
            align: 'right',
            lineBreak: false,
          });
          indexFlow.advance(rowH);
        }
        indexFlow.drawSeparators();
      }
    }

    // ---------- Cabecera corrida + pie en todas las páginas ----------
    const range = doc.bufferedPageRange();
    const dateText = formatDate(request.generatedAt, copy.locale);
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.save();
      if (i > range.start) {
        drawArrelsMark(doc, MARGIN_X, 28, 14, theme.accent);
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(INK);
        doc.text(copy.title, MARGIN_X + 19, 31.5, { lineBreak: false });
        doc.font('Helvetica').fontSize(8).fillColor(MID);
        doc.text(`${copy.slogan} · ${dateText}`, MARGIN_X, 32, {
          width: CONTENT_W,
          align: 'right',
          lineBreak: false,
        });
        doc
          .lineWidth(0.6)
          .strokeColor(theme.accent)
          .moveTo(MARGIN_X, 46)
          .lineTo(MARGIN_X + CONTENT_W, 46)
          .stroke();
      }
      const fy = PAGE_H - 30;
      doc
        .lineWidth(0.5)
        .strokeColor(LIGHT_RULE)
        .moveTo(MARGIN_X, fy - 6)
        .lineTo(MARGIN_X + CONTENT_W, fy - 6)
        .stroke();
      doc.font('Helvetica').fontSize(7.5).fillColor(DARK);
      doc.text(copy.footer, MARGIN_X, fy, {
        width: CONTENT_W - 70,
        lineBreak: false,
      });
      doc.font('Helvetica-Bold').fontSize(8).fillColor(INK);
      doc.text(`${copy.page} ${i + 1} / ${range.count}`, MARGIN_X + CONTENT_W - 70, fy, {
        width: 70,
        align: 'right',
        lineBreak: false,
      });
      doc.restore();
    }

    doc.end();
    return done;
  }
}

/**
 * Tema principal de un lugar (su pictograma en el mapa): si el PDF se filtró por tema, el primero de
 * esos temas que ofrece; si no, el de su primer servicio (igual que en la app).
 */
function mainCategory(center: PublicCenter, only?: ServiceCategory[]): ServiceCategory {
  const offered = new Set(center.services.map((s) => s.category));
  const match = (only ?? []).find((cat) => offered.has(cat));
  return match ?? center.services[0]?.category ?? 'otros';
}

/** Esquinas de la ciudad para que el mapa general muestre Barcelona entera junto al recuadro. */
function cornerPoints(): Array<{ lat: number; lng: number }> {
  return [
    { lat: 41.355, lng: 2.115 },
    { lat: 41.452, lng: 2.205 },
  ];
}
