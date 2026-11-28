import type {
  AppointmentPolicy,
  Lang,
  PetPolicy,
  ServiceCategory,
  SocialServicesBlock,
  WomenPolicy,
} from '@/backend/shared/domain/value-objects/Policies';
import type { DayOfWeek } from '@/backend/shared/domain/value-objects/Schedule';

/**
 * Textos del PDF imprimible por idioma. Se mantienen aquí (y no en translations.ts) para que el
 * documento impreso tenga un tono propio: frases cortas, lenguaje llano y etiquetas compactas.
 */
export interface PdfCopy {
  locale: string;
  brand: string;
  title: string;
  subtitle: string;
  slogan: string;
  generatedOn: string;
  howTitle: string;
  howSteps: [string, string, string];
  iconsLegend: { women: string; pets: string; schedule: string };
  thisCopy: string;
  places: (n: number) => string;
  qrTitle: string;
  qrHint: string;
  mapTitle: string;
  insetTitle: string;
  insetBoxLabel: (page: number) => string;
  legendNumber: string;
  legendMetro: string;
  sea: string;
  /** Créditos del mapa base real (teselas ICGC). */
  mapAttribution: string;
  noCoords: (n: number) => string;
  emergencyLabel: string;
  emergencyOther: string;
  socialTitle: string;
  socialIntro: string;
  socialDescriptions: Record<Exclude<SocialServicesBlock, 'none'>, string>;
  socialFallbackSisSaier: string;
  resourcesTitle: string;
  noResources: string;
  phone: string;
  transport: string;
  itinerant: string;
  allDays: string;
  and: string;
  hours24: string;
  askSchedule: string;
  womenSchedulePrefix: string;
  healthCard: string;
  waitingList: string;
  continued: string;
  indexTitle: string;
  indexHint: string;
  page: string;
  footer: string;
  days: Record<DayOfWeek, string>;
  categories: Record<ServiceCategory, string>;
  women: Record<Exclude<WomenPolicy, 'none'>, string>;
  pets: Record<PetPolicy, string>;
  appointment: Record<AppointmentPolicy, string>;
  docSubject: string;
}

const FOOTER = 'Arrels Fundació · Riereta 24, 08001 Barcelona · 934 412 990 · arrelsfundacio.org';

export const PDF_COPY: Record<Lang, PdfCopy> = {
  es: {
    locale: 'es-ES',
    brand: 'Arrels Fundació',
    title: 'Sobrevivir en la calle en Barcelona',
    subtitle: 'Lugares de acceso directo: no necesitas que te derive un servicio social.',
    slogan: '#nadiedurmiendoenlacalle',
    generatedOn: 'Generada el',
    howTitle: 'Cómo usar esta guía',
    howSteps: [
      'Busca en el mapa un número cerca de donde estás.',
      'Ese número está en la lista de lugares, ordenada por temas.',
      'Los horarios cambian: si puedes, llama antes o mira la guía digital.',
    ],
    iconsLegend: {
      women: 'Espacio u horario para mujeres',
      pets: 'Se admiten animales',
      schedule: 'Horario',
    },
    thisCopy: 'Esta copia',
    places: (n) => (n === 1 ? '1 lugar' : `${n} lugares`),
    qrTitle: 'Guía digital actualizada',
    qrHint: 'Escanea el código con el móvil',
    mapTitle: 'Mapa de lugares',
    insetTitle: 'Centro de Barcelona (mapa ampliado)',
    insetBoxLabel: (p) => `Centro: ver mapa ampliado en la pág. ${p}`,
    legendNumber: 'Icono + número = lugar (mismo número en la lista)',
    legendMetro: 'Metro',
    sea: 'Mar Mediterráneo',
    mapAttribution: 'Mapa base © ICGC · © colaboradores de OpenStreetMap',
    noCoords: (n) => `${n} lugar(es) sin ubicación en el mapa`,
    emergencyLabel: 'Urgencias sociales 24 horas (CUESB)',
    emergencyOther: 'Emergencias: 112',
    socialTitle: 'Servicios sociales · siempre disponibles',
    socialIntro: 'Si no sabes a dónde ir, empieza aquí. Esta sección aparece en todas las copias de la guía.',
    socialDescriptions: {
      CUESB: 'Urgencias sociales 24 h',
      SIS: 'Atención social en la calle',
      SAIER: 'Personas migrantes y refugiadas',
    },
    socialFallbackSisSaier:
      'SIS (atención social en la calle) y SAIER (personas migrantes): consulta direcciones en la guía digital.',
    resourcesTitle: 'Lugares por tema',
    noResources:
      'Ningún lugar coincide con esta selección. Los servicios sociales de esta guía siempre pueden ayudarte.',
    phone: 'Tel.',
    transport: 'Metro/bus:',
    itinerant: 'Varios puntos:',
    allDays: 'Todos los días',
    and: 'y',
    hours24: '24 horas, todos los días',
    askSchedule: 'Pregunta el horario',
    womenSchedulePrefix: 'Mujeres:',
    healthCard: 'Tarjeta sanitaria',
    waitingList: 'Lista de espera',
    continued: '(sigue)',
    indexTitle: 'Índice por número',
    indexHint: 'Número del mapa · nombre · páginas donde aparece',
    page: 'Pág.',
    footer: FOOTER,
    days: {
      mon: 'Lun',
      tue: 'Mar',
      wed: 'Mié',
      thu: 'Jue',
      fri: 'Vie',
      sat: 'Sáb',
      sun: 'Dom',
    },
    categories: {
      dormir: 'Dormir',
      alimentacion: 'Comer',
      higiene: 'Ducha e higiene',
      descansar: 'Descansar',
      consigna: 'Guardar tus cosas',
      atencion_sanitaria: 'Salud',
      drogodependencias: 'Si consumes drogas',
      asesoramiento: 'Orientación y derechos',
      insercion_laboral: 'Buscar trabajo',
      otros: 'Otros servicios',
    },
    women: {
      women_only: 'Solo mujeres',
      separate_space_or_hours: 'Espacio u horario para mujeres',
    },
    pets: {
      allowed_inside: 'Animales: pueden entrar',
      wait_outside: 'Animales: esperan en la puerta',
      takeaway_only: 'Con animal: solo para llevar',
      restricted: 'Animales: con condiciones',
      not_allowed: 'Sin animales',
    },
    appointment: {
      none: 'Sin cita',
      in_person_educator: 'Habla antes con un/a educador/a',
      in_person_other_day: 'Pide cita en persona',
      phone_or_web: 'Cita por teléfono o web',
      depends_on_urgency: 'Según urgencia',
    },
    docSubject: 'Guía imprimible de recursos de acceso directo en Barcelona',
  },
  ca: {
    locale: 'ca-ES',
    brand: 'Arrels Fundació',
    title: 'Sobreviure al carrer a Barcelona',
    subtitle: "Llocs d'accés directe: no cal que t'hi derivi un servei social.",
    slogan: '#ningúdormintalcarrer',
    generatedOn: 'Generada el',
    howTitle: 'Com fer servir aquesta guia',
    howSteps: [
      "Busca al mapa un número a prop d'on ets.",
      'Aquest número és a la llista de llocs, ordenada per temes.',
      'Els horaris canvien: si pots, truca abans o mira la guia digital.',
    ],
    iconsLegend: {
      women: 'Espai o horari per a dones',
      pets: "S'admeten animals",
      schedule: 'Horari',
    },
    thisCopy: 'Aquesta còpia',
    places: (n) => (n === 1 ? '1 lloc' : `${n} llocs`),
    qrTitle: 'Guia digital actualitzada',
    qrHint: 'Escaneja el codi amb el mòbil',
    mapTitle: 'Mapa de llocs',
    insetTitle: 'Centre de Barcelona (mapa ampliat)',
    insetBoxLabel: (p) => `Centre: mapa ampliat a la pàg. ${p}`,
    legendNumber: 'Icona + número = lloc (mateix número a la llista)',
    legendMetro: 'Metro',
    sea: 'Mar Mediterrània',
    mapAttribution: 'Mapa base © ICGC · © col·laboradors d’OpenStreetMap',
    noCoords: (n) => `${n} lloc(s) sense ubicació al mapa`,
    emergencyLabel: 'Urgències socials 24 hores (CUESB)',
    emergencyOther: 'Emergències: 112',
    socialTitle: 'Serveis socials · sempre disponibles',
    socialIntro: 'Si no saps on anar, comença aquí. Aquesta secció surt a totes les còpies de la guia.',
    socialDescriptions: {
      CUESB: 'Urgències socials 24 h',
      SIS: 'Atenció social al carrer',
      SAIER: 'Persones migrants i refugiades',
    },
    socialFallbackSisSaier:
      'SIS (atenció social al carrer) i SAIER (persones migrants): consulta les adreces a la guia digital.',
    resourcesTitle: 'Llocs per temes',
    noResources:
      'Cap lloc coincideix amb aquesta selecció. Els serveis socials d’aquesta guia sempre et poden ajudar.',
    phone: 'Tel.',
    transport: 'Metro/bus:',
    itinerant: 'Diversos punts:',
    allDays: 'Tots els dies',
    and: 'i',
    hours24: '24 hores, tots els dies',
    askSchedule: "Pregunta l'horari",
    womenSchedulePrefix: 'Dones:',
    healthCard: 'Targeta sanitària',
    waitingList: "Llista d'espera",
    continued: '(continua)',
    indexTitle: 'Índex per número',
    indexHint: 'Número del mapa · nom · pàgines on apareix',
    page: 'Pàg.',
    footer: FOOTER,
    days: {
      mon: 'Dl',
      tue: 'Dt',
      wed: 'Dc',
      thu: 'Dj',
      fri: 'Dv',
      sat: 'Ds',
      sun: 'Dg',
    },
    categories: {
      dormir: 'Dormir',
      alimentacion: 'Menjar',
      higiene: 'Dutxa i higiene',
      descansar: 'Descansar',
      consigna: 'Guardar les teves coses',
      atencion_sanitaria: 'Salut',
      drogodependencias: 'Si consumeixes drogues',
      asesoramiento: 'Orientació i drets',
      insercion_laboral: 'Buscar feina',
      otros: 'Altres serveis',
    },
    women: {
      women_only: 'Només dones',
      separate_space_or_hours: 'Espai o horari per a dones',
    },
    pets: {
      allowed_inside: 'Animals: poden entrar',
      wait_outside: "Animals: s'esperen a la porta",
      takeaway_only: 'Amb animal: només per emportar',
      restricted: 'Animals: amb condicions',
      not_allowed: 'Sense animals',
    },
    appointment: {
      none: 'Sense cita',
      in_person_educator: 'Parla abans amb un/a educador/a',
      in_person_other_day: 'Demana cita en persona',
      phone_or_web: 'Cita per telèfon o web',
      depends_on_urgency: "Segons l'urgència",
    },
    docSubject: "Guia imprimible de recursos d'accés directe a Barcelona",
  },
  en: {
    locale: 'en-GB',
    brand: 'Arrels Fundació',
    title: 'Surviving on the street in Barcelona',
    subtitle: 'Direct-access places: you do not need a referral from social services.',
    slogan: '#nadiedurmiendoenlacalle',
    generatedOn: 'Printed on',
    howTitle: 'How to use this guide',
    howSteps: [
      'Find a number on the map close to where you are.',
      'The same number is in the list of places, sorted by topic.',
      'Opening times change: if you can, call first or check the digital guide.',
    ],
    iconsLegend: {
      women: 'Space or hours for women',
      pets: 'Pets accepted',
      schedule: 'Opening times',
    },
    thisCopy: 'This copy',
    places: (n) => (n === 1 ? '1 place' : `${n} places`),
    qrTitle: 'Up-to-date digital guide',
    qrHint: 'Scan the code with your phone',
    mapTitle: 'Map of places',
    insetTitle: 'Barcelona city centre (enlarged map)',
    insetBoxLabel: (p) => `City centre: enlarged map on p. ${p}`,
    legendNumber: 'Icon + number = place (same number in the list)',
    legendMetro: 'Metro',
    sea: 'Mediterranean Sea',
    mapAttribution: 'Base map © ICGC · © OpenStreetMap contributors',
    noCoords: (n) => `${n} place(s) not shown on the map`,
    emergencyLabel: '24-hour social emergencies (CUESB)',
    emergencyOther: 'Emergencies: 112',
    socialTitle: 'Social services · always available',
    socialIntro: 'If you do not know where to go, start here. This section is in every copy of the guide.',
    socialDescriptions: {
      CUESB: '24-hour social emergencies',
      SIS: 'Street social support',
      SAIER: 'Migrants and refugees',
    },
    socialFallbackSisSaier:
      'SIS (street social support) and SAIER (migrants): see addresses in the digital guide.',
    resourcesTitle: 'Places by topic',
    noResources: 'No place matches this selection. The social services in this guide can always help you.',
    phone: 'Tel.',
    transport: 'Metro/bus:',
    itinerant: 'Several points:',
    allDays: 'Every day',
    and: 'and',
    hours24: '24 hours, every day',
    askSchedule: 'Ask for opening times',
    womenSchedulePrefix: 'Women:',
    healthCard: 'Health card',
    waitingList: 'Waiting list',
    continued: '(continued)',
    indexTitle: 'Index by number',
    indexHint: 'Map number · name · pages where it appears',
    page: 'p.',
    footer: FOOTER,
    days: {
      mon: 'Mon',
      tue: 'Tue',
      wed: 'Wed',
      thu: 'Thu',
      fri: 'Fri',
      sat: 'Sat',
      sun: 'Sun',
    },
    categories: {
      dormir: 'Sleeping',
      alimentacion: 'Food',
      higiene: 'Showers and hygiene',
      descansar: 'Resting',
      consigna: 'Storing your things',
      atencion_sanitaria: 'Health',
      drogodependencias: 'If you use drugs',
      asesoramiento: 'Advice and rights',
      insercion_laboral: 'Finding work',
      otros: 'Other services',
    },
    women: {
      women_only: 'Women only',
      separate_space_or_hours: 'Space or hours for women',
    },
    pets: {
      allowed_inside: 'Pets: allowed inside',
      wait_outside: 'Pets: wait at the door',
      takeaway_only: 'With a pet: takeaway only',
      restricted: 'Pets: with conditions',
      not_allowed: 'No pets',
    },
    appointment: {
      none: 'No appointment',
      in_person_educator: 'Talk to a support worker first',
      in_person_other_day: 'Ask for an appointment in person',
      phone_or_web: 'Appointment by phone or web',
      depends_on_urgency: 'Depends on urgency',
    },
    docSubject: 'Printable guide to direct-access services in Barcelona',
  },
};

export function getPdfCopy(lang: Lang): PdfCopy {
  return PDF_COPY[lang] ?? PDF_COPY.es;
}

/** Orden de los temas en la guía impresa: primero las necesidades más inmediatas. */
export const CATEGORY_ORDER: ServiceCategory[] = [
  'dormir',
  'alimentacion',
  'higiene',
  'descansar',
  'consigna',
  'atencion_sanitaria',
  'drogodependencias',
  'asesoramiento',
  'insercion_laboral',
  'otros',
];

/** Pictogramas de Arrels (public/icons/guide). `dormir` y `otros` no tienen PNG: se dibujan. */
export const CATEGORY_PICTOGRAM: Partial<Record<ServiceCategory, string>> = {
  descansar: 'descansar.png',
  alimentacion: 'comer.png',
  higiene: 'duchas.png',
  consigna: 'consigna.png',
  asesoramiento: 'drets.png',
  insercion_laboral: 'trabajo.png',
  drogodependencias: 'drogas.png',
  atencion_sanitaria: 'sanitaria.png',
};

export const CATEGORY_FALLBACK_GLYPH: Record<ServiceCategory, string> = {
  dormir: 'Z',
  alimentacion: 'C',
  higiene: 'D',
  descansar: 'R',
  consigna: 'G',
  atencion_sanitaria: '+',
  drogodependencias: 'D',
  asesoramiento: 'i',
  insercion_laboral: 'T',
  otros: 'i',
};
