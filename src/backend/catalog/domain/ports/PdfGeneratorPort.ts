import type { Lang, PublicCenter, ServiceCategory } from '../types';

export interface PdfGuideRequest {
  mode: 'full' | 'filtered' | 'selected';
  lang: Lang;
  centers: PublicCenter[];
  socialServices: PublicCenter[];
  filterSummary?: string;
  /** Si se filtró por tipo de servicio, el PDF solo lista esos temas. */
  categories?: ServiceCategory[];
  generatedAt: Date;
  guideUrl: string;
}

export interface PdfGeneratorPort {
  generateGuidePdf(request: PdfGuideRequest): Promise<Buffer>;
}
