import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type {
  PdfGeneratorPort,
  PdfGuideRequest,
} from '@/backend/catalog/domain/ports/PdfGeneratorPort';
import type { PublicCenter, PublicService } from '@/backend/catalog/domain/types';
import {
  BARCELONA_BOUNDS,
  BARCELONA_DISTRICTS,
  BARCELONA_MAJOR_ROADS,
  getDistrictName,
} from '@/backend/shared/domain/value-objects/District';
import type { Lang } from '@/backend/shared/domain/value-objects/Policies';
import { formatSchedule } from '@/backend/shared/domain/value-objects/Schedule';
import {
  APPOINTMENT_POLICY_LABELS,
  CATEGORY_LABELS,
  PET_POLICY_LABELS,
  WOMEN_POLICY_LABELS,
} from '@/lib/i18n/translations';

const PDF_COPY: Record<
  Lang,
  {
    headerTitle: string;
    slogan: string;
    subtitle: string;
    generatedLabel: string;
    qrTitle: string;
    mapTitle: string;
    mapLegendMarker: string;
    mapLegendSocial: string;
    mapLegendRoads: string;
    noCoordsNote: string;
    socialTitle: string;
    socialSubtitle: string;
    socialFallback: string;
    resourcesTitle: string;
    noResources: string;
    addressLabel: string;
    transportLabel: string;
    contactLabel: string;
    scheduleLabel: string;
    accessLabel: string;
    womenLabel: string;
    petsLabel: string;
    locationsLabel: string;
    notesLabel: string;
    healthCardLabel: string;
    continuationSuffix: string;
    pageLabel: string;
  }
> = {
  es: {
    headerTitle: 'Arrels Fundació · Guía de Calle Barcelona',
    slogan: '#nadiedurmiendoenlacalle',
    subtitle: 'Recursos de acceso directo (sin derivación previa)',
    generatedLabel: 'Generado',
    qrTitle: 'Guía digital actualizada',
    mapTitle: 'Mapa de Barcelona (recursos numerados)',
    mapLegendMarker: 'Recurso numerado en las fichas',
    mapLegendSocial: 'Servicios Sociales (SIS / SAIER / CUESB)',
    mapLegendRoads: 'Ejes viarios principales',
    noCoordsNote: 'Sin coordenadas en el mapa',
    socialTitle: 'SERVICIOS SOCIALES DE REFERENCIA (SIS / SAIER / CUESB)',
    socialSubtitle:
      'Atención social y urgencias municipales. Bloque siempre incluido con independencia de los filtros.',
    socialFallback:
      'Urgencias sociales 24h (CUESB): 900 703 030 · Consulta SIS y SAIER en la guía digital.',
    resourcesTitle: 'Recursos de acceso directo',
    noResources:
      'Ningún otro recurso coincide con los filtros aplicados. Recuerda que los Servicios Sociales de Referencia siguen disponibles arriba.',
    addressLabel: 'Dirección',
    transportLabel: 'Metro / Bus',
    contactLabel: 'Contacto',
    scheduleLabel: 'Horario',
    accessLabel: 'Acceso',
    womenLabel: 'Mujeres',
    petsLabel: 'Mascotas',
    locationsLabel: 'Puntos itinerantes',
    notesLabel: 'Notas',
    healthCardLabel: 'Requiere tarjeta sanitaria',
    continuationSuffix: 'continuación',
    pageLabel: 'Pág.',
  },
  ca: {
    headerTitle: 'Arrels Fundació · Guia de Carrer Barcelona',
    slogan: '#ningúdormintalcarrer',
    subtitle: "Recursos d'accés directe (sense derivació prèvia)",
    generatedLabel: 'Generat',
    qrTitle: 'Guia digital actualitzada',
    mapTitle: 'Mapa de Barcelona (recursos numerats)',
    mapLegendMarker: 'Recurs numerat a les fitxes',
    mapLegendSocial: 'Serveis Socials (SIS / SAIER / CUESB)',
    mapLegendRoads: 'Eixos viaris principals',
    noCoordsNote: 'Sense coordenades al mapa',
    socialTitle: 'SERVEIS SOCIALS DE REFERÈNCIA (SIS / SAIER / CUESB)',
    socialSubtitle:
      'Atenció social i urgències municipals. Bloc sempre inclòs amb independència dels filtres.',
    socialFallback:
      'Urgències socials 24h (CUESB): 900 703 030 · Consulta SIS i SAIER a la guia digital.',
    resourcesTitle: "Recursos d'accés directe",
    noResources:
      'Cap altre recurs coincideix amb els filtres aplicats. Recorda que els Serveis Socials de Referència segueixen disponibles a dalt.',
    addressLabel: 'Adreça',
    transportLabel: 'Metro / Bus',
    contactLabel: 'Contacte',
    scheduleLabel: 'Horari',
    accessLabel: 'Horari i accés',
    womenLabel: 'Dones',
    petsLabel: 'Animals',
    locationsLabel: 'Punts itinerants',
    notesLabel: 'Notes',
    healthCardLabel: 'Requereix targeta sanitària',
    continuationSuffix: 'continuació',
    pageLabel: 'Pàg.',
  },
};

function formatGenerationTimestamp(date: Date, lang: Lang): string {
  const locale = lang === 'ca' ? 'ca-ES' : 'es-ES';
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/Madrid',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function drawArrelsVectorLogo(doc: PDFKit.PDFDocument, x: number, y: number, size: number): void {
  const scale = size / 40;
  doc.save();
  doc.translate(x, y);
  doc.scale(scale);
  doc.strokeColor('#000000').lineCap('round').lineJoin('round');

  // Tejado / casa
  doc.lineWidth(3.2).moveTo(6, 20).lineTo(20, 7).lineTo(34, 20).stroke();

  // Tronco y ramas (arrels)
  doc.lineWidth(2.6).moveTo(20, 14).lineTo(20, 34).stroke();
  doc
    .moveTo(12, 24)
    .bezierCurveTo(12, 20, 16, 18, 20, 22)
    .bezierCurveTo(24, 18, 28, 20, 28, 24)
    .stroke();
  doc.moveTo(14, 33).bezierCurveTo(16, 29, 24, 29, 26, 33).stroke();

  doc.restore();
}

function drawBarcelonaMap(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  height: number,
  centers: PublicCenter[],
  socialServices: PublicCenter[],
  lang: Lang
): { unmappedCount: number } {
  const copy = PDF_COPY[lang];
  const pad = 10;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const cosLat = Math.cos((41.39 * Math.PI) / 180);
  const lngSpan = (BARCELONA_BOUNDS.maxLng - BARCELONA_BOUNDS.minLng) * cosLat;
  const latSpan = BARCELONA_BOUNDS.maxLat - BARCELONA_BOUNDS.minLat;
  const scale = Math.min(innerW / lngSpan, innerH / latSpan);

  const drawnW = lngSpan * scale;
  const drawnH = latSpan * scale;
  const offsetX = x + pad + (innerW - drawnW) / 2;
  const offsetY = y + pad + (innerH - drawnH) / 2;

  const project = (lat: number, lng: number): [number, number] => {
    const px = offsetX + (lng - BARCELONA_BOUNDS.minLng) * cosLat * scale;
    const py = offsetY + (BARCELONA_BOUNDS.maxLat - lat) * scale;
    return [px, py];
  };

  doc.save();
  doc.rect(x, y, width, height).fillColor('#FAFAFA').fill();
  doc.rect(x, y, width, height).clip();

  // 1. Polígonos de los 10 distritos de Barcelona
  for (const district of BARCELONA_DISTRICTS) {
    if (district.polygon.length < 3) continue;
    doc.save();
    const [firstX, firstY] = project(district.polygon[0][0], district.polygon[0][1]);
    doc.moveTo(firstX, firstY);
    for (let i = 1; i < district.polygon.length; i++) {
      const [px, py] = project(district.polygon[i][0], district.polygon[i][1]);
      doc.lineTo(px, py);
    }
    doc.closePath();
    doc.fillAndStroke('#F0F0F0', '#555555');
    doc.restore();
  }

  // 2. Ejes viarios principales
  doc.save();
  doc.strokeColor('#888888').lineWidth(0.7).dash(3, { space: 2 });
  for (const road of BARCELONA_MAJOR_ROADS) {
    if (road.points.length < 2) continue;
    const [sx, sy] = project(road.points[0][0], road.points[0][1]);
    doc.moveTo(sx, sy);
    for (let i = 1; i < road.points.length; i++) {
      const [px, py] = project(road.points[i][0], road.points[i][1]);
      doc.lineTo(px, py);
    }
    doc.stroke();
  }
  doc.undash();
  doc.restore();

  // 3. Etiquetas discretas de distrito
  doc.save();
  doc.font('Helvetica').fontSize(5.5).fillColor('#4A4A4A');
  for (const district of BARCELONA_DISTRICTS) {
    const [cx, cy] = project(district.centroid[0], district.centroid[1]);
    doc.text(district.name.toUpperCase(), cx - 34, cy - 3, {
      width: 68,
      align: 'center',
      lineBreak: false,
    });
  }
  doc.restore();

  // 4. Marcadores cuadrados [S] para Servicios Sociales (si tienen coordenadas y no están ya en centers)
  const centerIds = new Set(centers.map((c) => c.id));
  for (const ss of socialServices) {
    if (centerIds.has(ss.id)) continue;
    if (typeof ss.latitude !== 'number' || typeof ss.longitude !== 'number') continue;
    const [sx, sy] = project(ss.latitude, ss.longitude);
    doc.save();
    doc.rect(sx - 5.5, sy - 5.5, 11, 11).fillAndStroke('#FFFFFF', '#000000');
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#000000');
    doc.text('S', sx - 5.5, sy - 3, { width: 11, align: 'center', lineBreak: false });
    doc.restore();
  }

  // 5. Marcadores circulares numerados (1, 2, 3...) en negro sólido con número blanco
  let unmappedCount = 0;
  centers.forEach((center, idx) => {
    if (typeof center.latitude !== 'number' || typeof center.longitude !== 'number') {
      unmappedCount++;
      return;
    }
    const num = String(idx + 1);
    const [mx, my] = project(center.latitude, center.longitude);
    const radius = num.length >= 3 ? 6.8 : 6.0;

    doc.save();
    doc.circle(mx, my, radius + 1.2).fillColor('#FFFFFF').fill();
    doc.circle(mx, my, radius).fillColor('#000000').fill();
    doc
      .font('Helvetica-Bold')
      .fontSize(num.length >= 3 ? 4.8 : 5.8)
      .fillColor('#FFFFFF');
    doc.text(num, mx - radius, my - (num.length >= 3 ? 2.4 : 2.8), {
      width: radius * 2,
      align: 'center',
      lineBreak: false,
    });
    doc.restore();
  });

  doc.restore(); // Quita clip

  // Marco exterior del mapa
  doc.save().strokeColor('#000000').lineWidth(1).rect(x, y, width, height).stroke().restore();

  // Leyenda en B&N debajo del mapa
  const legendY = y + height + 5;
  doc.save();
  doc.circle(x + 6, legendY + 4, 4.5).fillColor('#000000').fill();
  doc.font('Helvetica-Bold').fontSize(5.5).fillColor('#FFFFFF');
  doc.text('1', x + 1.5, legendY + 1.5, { width: 9, align: 'center', lineBreak: false });

  doc.font('Helvetica').fontSize(7.5).fillColor('#111111');
  let cursorX = x + 14;
  doc.text(copy.mapLegendMarker, cursorX, legendY, { lineBreak: false });
  cursorX += doc.widthOfString(copy.mapLegendMarker) + 14;

  doc.rect(cursorX, legendY, 8, 8).fillAndStroke('#FFFFFF', '#000000');
  doc.font('Helvetica-Bold').fontSize(5.5).fillColor('#000000');
  doc.text('S', cursorX, legendY + 1.5, { width: 8, align: 'center', lineBreak: false });
  cursorX += 12;

  doc.font('Helvetica').fontSize(7.5).fillColor('#111111');
  doc.text(copy.mapLegendSocial, cursorX, legendY, { lineBreak: false });
  cursorX += doc.widthOfString(copy.mapLegendSocial) + 14;

  doc
    .strokeColor('#666666')
    .lineWidth(0.8)
    .dash(3, { space: 2 })
    .moveTo(cursorX, legendY + 4)
    .lineTo(cursorX + 14, legendY + 4)
    .stroke();
  doc.undash();
  doc.text(copy.mapLegendRoads, cursorX + 18, legendY, { lineBreak: false });

  if (unmappedCount > 0) {
    doc.font('Helvetica-Oblique').fontSize(7).fillColor('#444444');
    doc.text(`${copy.noCoordsNote}: ${unmappedCount}`, x, legendY + 11, {
      width,
      lineBreak: false,
    });
  }
  doc.restore();

  return { unmappedCount };
}

function buildContactLine(center: PublicCenter): string {
  const parts: string[] = [];
  if (center.publicPhone) parts.push(`Tel: ${center.publicPhone}`);
  if (center.publicEmail) parts.push(center.publicEmail);
  if (center.publicWebsite) parts.push(center.publicWebsite);
  return parts.join(' · ');
}

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number): boolean {
  const pageBottom = doc.page.height - doc.page.margins.bottom;
  if (doc.y + neededHeight > pageBottom) {
    doc.addPage();
    return true;
  }
  return false;
}

function renderSocialServicesBlock(
  doc: PDFKit.PDFDocument,
  socialServices: PublicCenter[],
  lang: Lang,
  left: number,
  width: number
): void {
  const copy = PDF_COPY[lang];
  ensureSpace(doc, 95);

  const headerY = doc.y;
  doc.save();
  doc.rect(left, headerY, width, 20).fillColor('#111111').fill();
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#FFFFFF');
  doc.text(copy.socialTitle, left + 8, headerY + 5, { width: width - 16, lineBreak: false });
  doc.restore();

  doc.y = headerY + 23;
  doc.font('Helvetica-Oblique').fontSize(8).fillColor('#333333');
  doc.text(copy.socialSubtitle, left + 2, doc.y, { width: width - 4 });
  doc.moveDown(0.35);

  if (socialServices.length === 0) {
    const boxY = doc.y;
    doc.save();
    doc.rect(left, boxY, width, 26).fillAndStroke('#F4F4F4', '#000000');
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000');
    doc.text(copy.socialFallback, left + 8, boxY + 8, { width: width - 16 });
    doc.restore();
    doc.y = boxY + 32;
    return;
  }

  for (const center of socialServices) {
    ensureSpace(doc, 54);
    const startY = doc.y;
    const contact = buildContactLine(center);
    const districtName = getDistrictName(center.district);

    // Barra lateral gruesa B&N para destacar cada recurso de Servicios Sociales
    doc.save();
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000');
    doc.text(`[${center.socialServicesBlock}] ${center.name}`, left + 10, startY + 2, {
      width: width - 16,
    });

    doc.font('Helvetica').fontSize(8).fillColor('#1D1D1B');
    doc.text(`${center.address} (${districtName})`, left + 10, doc.y, { width: width - 16 });

    const metaParts: string[] = [];
    if (center.publicTransport) metaParts.push(`${copy.transportLabel}: ${center.publicTransport}`);
    if (contact) metaParts.push(contact);
    if (metaParts.length > 0) {
      doc.text(metaParts.join(' · '), left + 10, doc.y, { width: width - 16 });
    }

    if (center.services.length > 0) {
      const summaries = center.services.slice(0, 3).map((s) => {
        const cat = CATEGORY_LABELS[lang][s.category];
        const sched = formatSchedule(s.schedule, lang);
        return `${cat}: ${sched}`;
      });
      doc.font('Helvetica').fontSize(7.5).fillColor('#333333');
      doc.text(summaries.join(' | '), left + 10, doc.y, { width: width - 16 });
    }

    const endY = doc.y + 4;
    doc.rect(left, startY, 3, endY - startY).fillColor('#000000').fill();
    doc
      .strokeColor('#CCCCCC')
      .lineWidth(0.5)
      .moveTo(left + 4, endY)
      .lineTo(left + width, endY)
      .stroke();
    doc.restore();

    doc.y = endY + 4;
  }
}

function renderServiceDetail(
  doc: PDFKit.PDFDocument,
  service: PublicService,
  lang: Lang,
  left: number,
  width: number,
  centerNumber: number,
  centerName: string
): void {
  const copy = PDF_COPY[lang];
  const didBreak = ensureSpace(doc, 54);
  if (didBreak) {
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#444444');
    doc.text(`#${centerNumber} ${centerName} (${copy.continuationSuffix})`, left, doc.y, {
      width,
    });
    doc.moveDown(0.2);
  }

  const catLabel = CATEGORY_LABELS[lang][service.category];
  const titleParts = [`• ${catLabel}`];
  if (service.name && service.name.toLowerCase() !== catLabel.toLowerCase()) {
    titleParts.push(`— ${service.name}`);
  }
  if (service.subServices.length > 0) {
    titleParts.push(`(${service.subServices.slice(0, 4).join(', ')})`);
  }

  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000');
  doc.text(titleParts.join(' '), left + 6, doc.y, { width: width - 12 });

  doc.font('Helvetica').fontSize(8).fillColor('#1D1D1B');
  doc.text(`${copy.scheduleLabel}: ${formatSchedule(service.schedule, lang)}`, left + 14, doc.y, {
    width: width - 20,
  });

  const accessParts = [APPOINTMENT_POLICY_LABELS[lang][service.appointmentPolicy]];
  if (service.appointmentNotes) accessParts.push(service.appointmentNotes);
  if (service.healthCardRequired === true) accessParts.push(copy.healthCardLabel);
  if (service.documentationNotes) accessParts.push(service.documentationNotes);
  doc.text(`${copy.accessLabel}: ${accessParts.join(' · ')}`, left + 14, doc.y, {
    width: width - 20,
  });

  // Indicadores explícitos en texto para Mujeres y Mascotas (nunca solo color)
  const womenText = WOMEN_POLICY_LABELS[lang][service.womenPolicy];
  const womenExtras: string[] = [];
  if (service.womenSchedule && service.womenPolicy !== 'none') {
    womenExtras.push(formatSchedule(service.womenSchedule, lang));
  }
  if (service.womenNotes) womenExtras.push(service.womenNotes);

  const petText = PET_POLICY_LABELS[lang][service.petPolicy];
  const petExtras: string[] = [];
  if (service.petNotes) petExtras.push(service.petNotes);

  const policyLine =
    `[${copy.womenLabel.toUpperCase()}: ${womenText}${womenExtras.length ? ` (${womenExtras.join('; ')})` : ''}]  ` +
    `[${copy.petsLabel.toUpperCase()}: ${petText}${petExtras.length ? ` (${petExtras.join('; ')})` : ''}]`;

  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#111111');
  doc.text(policyLine, left + 14, doc.y, { width: width - 20 });

  if (service.locations && service.locations.length > 0) {
    const locSummary = service.locations
      .map((l) => `${l.label ? `${l.label}: ` : ''}${l.address}`)
      .join(' | ');
    doc.font('Helvetica').fontSize(7.5).fillColor('#333333');
    doc.text(`${copy.locationsLabel}: ${locSummary}`, left + 14, doc.y, { width: width - 20 });
  }

  if (service.publicNotes) {
    doc.font('Helvetica-Oblique').fontSize(7.5).fillColor('#333333');
    doc.text(`${copy.notesLabel}: ${service.publicNotes}`, left + 14, doc.y, { width: width - 20 });
  }

  doc.moveDown(0.2);
}

function renderCenterCard(
  doc: PDFKit.PDFDocument,
  center: PublicCenter,
  index: number,
  lang: Lang,
  left: number,
  width: number
): void {
  const copy = PDF_COPY[lang];
  const num = index + 1;
  ensureSpace(doc, 105);

  const headerY = doc.y;
  const districtName = getDistrictName(center.district);

  doc.save();
  doc.rect(left, headerY, width, 19).fillAndStroke('#EAEAEA', '#000000');

  // Badge numerado en negro sólido con número blanco
  const badgeW = num >= 100 ? 28 : 22;
  doc.rect(left + 3, headerY + 2.5, badgeW, 14).fillColor('#000000').fill();
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#FFFFFF');
  doc.text(`#${num}`, left + 3, headerY + 5, { width: badgeW, align: 'center', lineBreak: false });

  // Nombre del recurso y distrito
  const nameX = left + badgeW + 8;
  const districtW = 125;
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#000000');
  doc.text(center.name, nameX, headerY + 4.5, {
    width: width - badgeW - districtW - 16,
    ellipsis: true,
    lineBreak: false,
  });

  doc.font('Helvetica-Bold').fontSize(8).fillColor('#222222');
  doc.text(districtName, left + width - districtW - 6, headerY + 5.5, {
    width: districtW,
    align: 'right',
    lineBreak: false,
  });
  doc.restore();

  doc.y = headerY + 23;

  // Datos de ubicación y contacto
  doc.font('Helvetica').fontSize(8.2).fillColor('#111111');
  const fullAddress = `${center.address}${center.postalCode ? `, ${center.postalCode}` : ''}, ${center.city || 'Barcelona'} (${districtName})`;
  doc.text(`${copy.addressLabel}: ${fullAddress}`, left + 4, doc.y, { width: width - 8 });

  if (center.publicTransport) {
    doc.text(`${copy.transportLabel}: ${center.publicTransport}`, left + 4, doc.y, {
      width: width - 8,
    });
  }

  const contact = buildContactLine(center);
  if (contact) {
    doc.text(`${copy.contactLabel}: ${contact}`, left + 4, doc.y, { width: width - 8 });
  }

  doc.moveDown(0.25);

  for (const service of center.services) {
    renderServiceDetail(doc, service, lang, left, width, num, center.name);
  }

  doc.save();
  doc
    .strokeColor('#000000')
    .lineWidth(0.6)
    .moveTo(left, doc.y + 1)
    .lineTo(left + width, doc.y + 1)
    .stroke();
  doc.restore();
  doc.y += 7;
}

/**
 * Adaptador de infraestructura que genera la guía imprimible en B&N usando PDFKit + QRCode.
 */
export class PdfKitGuideGenerator implements PdfGeneratorPort {
  async generateGuidePdf(request: PdfGuideRequest): Promise<Buffer> {
    const lang: Lang = request.lang ?? 'es';
    const copy = PDF_COPY[lang];
    const guideUrl =
      request.guideUrl || 'https://www.arrelsfundacio.org/es/guia-practica/';

    const qrBuffer = await QRCode.toBuffer(guideUrl, {
      type: 'png',
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    });

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 32, bottom: 42, left: 34, right: 34 },
      bufferPages: true,
      compress: false,
      info: {
        Title: copy.headerTitle,
        Author: 'Arrels Fundació',
        Subject: copy.subtitle,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const bufferPromise = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    const left = doc.page.margins.left;
    const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // 1. Cabecera B&N de alto contraste + Logo + QR estático
    const headerTop = doc.y;
    const qrBoxSize = 62;
    const qrPanelW = 104;
    const textColW = width - qrPanelW - 12;

    doc.save();
    doc.rect(left, headerTop, width, 84).fillAndStroke('#FFFFFF', '#000000');

    drawArrelsVectorLogo(doc, left + 10, headerTop + 10, 32);

    const titleX = left + 48;
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#000000');
    doc.text(copy.headerTitle, titleX, headerTop + 10, { width: textColW - 44 });

    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#111111');
    doc.text(`${copy.slogan} · ${copy.subtitle}`, titleX, doc.y + 1, { width: textColW - 44 });

    const generatedText = `${copy.generatedLabel}: ${formatGenerationTimestamp(request.generatedAt, lang)}`;
    doc.font('Helvetica').fontSize(8).fillColor('#222222');
    doc.text(generatedText, left + 10, headerTop + 50, { width: textColW - 4 });

    if (request.filterSummary) {
      doc.font('Helvetica-Bold').fontSize(7.8).fillColor('#000000');
      doc.text(request.filterSummary, left + 10, headerTop + 62, {
        width: textColW - 4,
        ellipsis: true,
        lineBreak: false,
      });
    }

    // Panel QR estático a la derecha
    const qrPanelX = left + width - qrPanelW - 6;
    doc.image(qrBuffer, qrPanelX + (qrPanelW - qrBoxSize) / 2, headerTop + 5, {
      width: qrBoxSize,
      height: qrBoxSize,
    });
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#000000');
    doc.text(copy.qrTitle, qrPanelX, headerTop + 69, {
      width: qrPanelW,
      align: 'center',
      lineBreak: false,
    });
    doc.restore();

    doc.y = headerTop + 94;

    // 2. Mapa vectorial de Barcelona en B&N con marcadores numerados
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#000000');
    doc.text(copy.mapTitle, left, doc.y, { width });
    doc.moveDown(0.2);

    const mapY = doc.y;
    const mapH = 212;
    const { unmappedCount } = drawBarcelonaMap(
      doc,
      left,
      mapY,
      width,
      mapH,
      request.centers,
      request.socialServices,
      lang
    );
    doc.y = mapY + mapH + (unmappedCount > 0 ? 28 : 18);

    // 3. Bloque obligatorio de Servicios Sociales (SIS / SAIER / CUESB)
    renderSocialServicesBlock(doc, request.socialServices, lang, left, width);
    doc.moveDown(0.4);

    // 4. Fichas numeradas (#1, #2...) emparejadas con el mapa
    ensureSpace(doc, 48);
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#000000');
    doc.text(`${copy.resourcesTitle} (${request.centers.length})`, left, doc.y, { width });
    doc.moveDown(0.3);

    if (request.centers.length === 0) {
      const emptyY = doc.y;
      doc.save();
      doc.rect(left, emptyY, width, 34).fillAndStroke('#F4F4F4', '#555555');
      doc.font('Helvetica').fontSize(8.5).fillColor('#111111');
      doc.text(copy.noResources, left + 8, emptyY + 8, { width: width - 16 });
      doc.restore();
      doc.y = emptyY + 42;
    } else {
      request.centers.forEach((center, idx) => {
        renderCenterCard(doc, center, idx, lang, left, width);
      });
    }

    // 5. Pies de página en todas las páginas
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;

      const footerY = doc.page.height - 26;
      doc.save();
      doc
        .strokeColor('#888888')
        .lineWidth(0.5)
        .moveTo(left, footerY - 4)
        .lineTo(left + width, footerY - 4)
        .stroke();
      doc.font('Helvetica').fontSize(7).fillColor('#444444');
      doc.text(`Arrels Fundació · ${copy.slogan} · ${guideUrl}`, left, footerY, {
        width: width - 70,
        ellipsis: true,
        lineBreak: false,
      });
      doc.text(`${copy.pageLabel} ${i + 1} / ${range.count}`, left + width - 65, footerY, {
        width: 65,
        align: 'right',
        lineBreak: false,
      });
      doc.restore();

      doc.page.margins.bottom = prevBottom;
    }

    doc.end();
    return bufferPromise;
  }
}
