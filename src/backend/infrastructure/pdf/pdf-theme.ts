/** Colores de marca de Arrels Fundació. */
export const ARRELS_RED = '#8A2003';
export const ARRELS_DEEP = '#481102';
export const ARRELS_SOFT = '#FAF3F0';
export const ARRELS_INK = '#1D1D1B';

/**
 * Paleta del PDF (siempre en color). Los tonos de Arrels se usan solo como acento (marcadores,
 * títulos, pictogramas, recuadros); el texto sigue en negro. El rojo #8A2003 es muy oscuro
 * (luminancia ~0,05), así que si alguien lo imprime en B&N sale gris oscuro y el blanco encima se
 * sigue leyendo.
 */
export interface PdfTheme {
  /** Títulos, reglas de sección, logo, número 24 h. */
  accent: string;
  /** Relleno de los números (mapa, fichas, índice). */
  marker: string;
  /** Líneas guía de los marcadores desplazados en el mapa. */
  leader: string;
  /** Fondo suave de recuadros (teléfono 24 h, cabecera de Servicios Sociales). */
  soft: string;
  /** Borde de la franja 24 h de la portada. */
  stripBorder: string;
  /** Etiquetas, marco y marcadores del bloque de Servicios Sociales (distinto de los lugares). */
  social: string;
  /** Velo blanco sobre el mapa base (0 = mapa tal cual). */
  basemapWash: number;
}

export const PDF_THEME: PdfTheme = {
  accent: ARRELS_RED,
  marker: ARRELS_RED,
  leader: ARRELS_DEEP,
  soft: ARRELS_SOFT,
  stripBorder: ARRELS_RED,
  social: ARRELS_INK,
  basemapWash: 0.38,
};
