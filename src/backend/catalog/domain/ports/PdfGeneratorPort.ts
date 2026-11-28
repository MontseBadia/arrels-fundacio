import type { Lang, PublicCenter } from '../types';

export interface PdfGuideRequest {
  mode: 'full' | 'filtered' | 'selected';
  lang: Lang;
  centers: PublicCenter[];
  socialServices: PublicCenter[];
  filterSummary?: string;
  generatedAt: Date;
  guideUrl: string;
}

export interface PdfGeneratorPort {
  generateGuidePdf(request: PdfGuideRequest): Promise<Buffer>;
}
