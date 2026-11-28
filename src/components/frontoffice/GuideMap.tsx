'use client';

import React, { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import './guide-map.css';
import type * as Leaflet from 'leaflet';
import type { PublicCenter } from '@/backend/catalog/domain/types';
import type { Lang, ServiceCategory } from '@/backend/shared/domain/value-objects/Policies';
import { isCenterOpenNow } from '@/lib/frontoffice/catalog-filter';
import {
  BARCELONA_BOUNDS,
  BARCELONA_CENTER,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  TILE_ATTRIBUTION,
  TILE_URL_TEMPLATE,
  OFFLINE_MAX_NATIVE_ZOOM,
} from '@/lib/frontoffice/map-config';
import { FALLBACK_GLYPH_SVG, GUIDE_ICON_SRC, type GuideIconKind } from './GuideIcon';

export interface GuideMapProps {
  centers: PublicCenter[];
  socialServices: PublicCenter[];
  activeCenterId: string | null;
  /** Temas activos en el filtro: el marcador muestra el primero que ofrezca el centro. */
  activeCategories: readonly ServiceCategory[];
  userLocation: { lat: number; lng: number } | null;
  lang: Lang;
  onSelectCenter: (center: PublicCenter) => void;
  className?: string;
  /** Espacio (px) ocupado por controles flotantes encima del mapa, para no tapar marcadores al encuadrar. */
  fitPadding?: { top: number; right: number; bottom: number; left: number };
  /** Botones +/− (en móvil se usa el gesto de pellizco). */
  showZoomControl?: boolean;
}

type LeafletModule = typeof Leaflet;

/** Tesela gris neutra (1x1 PNG #ECECEA) para cuando no hay conexión ni caché. */
const ERROR_TILE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN48+YVAAWKAsNj9CBoAAAAAElFTkSuQmCC';

/** 1x1 PNG transparente. */
const TRANSPARENT_TILE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const PIN_W = 30;
const PIN_H = 34;
const SOCIAL_W = 36;
const SOCIAL_H = 40;
const FOCUS_ZOOM = 15;
/** A este zoom o menos, las chinchetas se dibujan más pequeñas (clase `.guide-map--far`). */
const FAR_ZOOM = 13;
/** El activo siempre por encima del resto (Leaflet suma la coordenada Y en píxeles al z-index). */
const ACTIVE_Z = 20000;
const USER_Z = 15000;
const BOUNDS_PAD = 0.04;

const MAP_TEXT: Record<Lang, { userHere: string; mapLabel: string }> = {
  es: { userHere: 'Tú estás aquí', mapLabel: 'Mapa de recursos' },
  ca: { userHere: 'Ets aquí', mapLabel: 'Mapa de recursos' },
  en: { userHere: 'You are here', mapLabel: 'Map of places' },
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasCoords(c: PublicCenter): c is PublicCenter & { latitude: number; longitude: number } {
  return typeof c.latitude === 'number' && typeof c.longitude === 'number';
}

function markerKind(center: PublicCenter, activeCategories: readonly ServiceCategory[]): GuideIconKind {
  const match = activeCategories.find((cat) => center.services.some((s) => s.category === cat));
  if (match) return match;
  return center.services[0]?.category ?? 'otros';
}

function pinHtml(kind: GuideIconKind): string {
  // Servicios sociales municipales: chincheta tinta con escudo (oficial/distinto); el resto en rojo Arrels.
  if (kind === 'social') {
    return `<div class="guide-marker__pin guide-marker__pin--ink"><span class="guide-marker__circle">${FALLBACK_GLYPH_SVG.social ?? ''}</span><span class="guide-marker__tip"></span></div>`;
  }
  const src = GUIDE_ICON_SRC[kind];
  if (src) {
    return `<div class="guide-marker__pin"><img src="${src}" alt="" draggable="false"/></div>`;
  }
  const glyph = FALLBACK_GLYPH_SVG[kind] ?? FALLBACK_GLYPH_SVG.otros ?? '';
  return `<div class="guide-marker__pin"><span class="guide-marker__circle">${glyph}</span><span class="guide-marker__tip"></span></div>`;
}

function markerClass(base: string, isActive: boolean, isClosed: boolean): string {
  return `guide-marker ${base}${isActive ? ' is-active' : ''}${isClosed ? ' is-closed' : ''}`;
}

interface MarkerEntry {
  marker: Leaflet.Marker;
  center: PublicCenter;
  baseZ: number;
}

export function GuideMap({
  centers,
  socialServices,
  activeCenterId,
  activeCategories,
  userLocation,
  lang,
  onSelectCenter,
  className = '',
  fitPadding,
  showZoomControl = true,
}: GuideMapProps) {
  const fitPaddingRef = useRef(fitPadding);
  fitPaddingRef.current = fitPadding;
  const showZoomRef = useRef(showZoomControl);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const LRef = useRef<LeafletModule | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const groupRef = useRef<Leaflet.LayerGroup | null>(null);
  const markersRef = useRef<Map<string, MarkerEntry>>(new Map());
  const userMarkerRef = useRef<Leaflet.Marker | null>(null);
  const hadUserLocationRef = useRef(false);
  const [ready, setReady] = useState(false);

  const onSelectRef = useRef(onSelectCenter);
  onSelectRef.current = onSelectCenter;
  const activeIdRef = useRef(activeCenterId);
  activeIdRef.current = activeCenterId;

  const text = MAP_TEXT[lang] ?? MAP_TEXT.es;
  const userLabel = text.userHere;
  const mapLabel = text.mapLabel;

  // 1. Instancia única del mapa
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const L = await import('leaflet');
      if (cancelled || !containerRef.current || mapRef.current) return;

      const latPad = (BARCELONA_BOUNDS.north - BARCELONA_BOUNDS.south) * BOUNDS_PAD + 0.02;
      const lngPad = (BARCELONA_BOUNDS.east - BARCELONA_BOUNDS.west) * BOUNDS_PAD + 0.02;
      const maxBounds = L.latLngBounds(
        [BARCELONA_BOUNDS.south - latPad, BARCELONA_BOUNDS.west - lngPad],
        [BARCELONA_BOUNDS.north + latPad, BARCELONA_BOUNDS.east + lngPad]
      );

      const map = L.map(containerRef.current, {
        center: BARCELONA_CENTER,
        zoom: 13,
        minZoom: MAP_MIN_ZOOM,
        maxZoom: MAP_MAX_ZOOM,
        maxBounds,
        maxBoundsViscosity: 0.8,
        zoomControl: false,
        attributionControl: false,
        keyboard: true,
      });

      if (showZoomRef.current) L.control.zoom({ position: 'bottomright' }).addTo(map);
      L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);

      // Capa base: hasta z14 (lo que se guarda por defecto para uso sin conexión).
      // Más cerca se amplían estas teselas, así que sin red las calles siguen visibles.
      L.tileLayer(TILE_URL_TEMPLATE, {
        attribution: TILE_ATTRIBUTION,
        minZoom: MAP_MIN_ZOOM,
        maxZoom: MAP_MAX_ZOOM,
        maxNativeZoom: OFFLINE_MAX_NATIVE_ZOOM,
        crossOrigin: true,
        errorTileUrl: ERROR_TILE,
        detectRetina: false,
      }).addTo(map);
      // Capa de detalle (z15+): con red se ve nítida; sin red y sin caché es transparente.
      L.tileLayer(TILE_URL_TEMPLATE, {
        minZoom: OFFLINE_MAX_NATIVE_ZOOM + 1,
        maxZoom: MAP_MAX_ZOOM,
        crossOrigin: true,
        errorTileUrl: TRANSPARENT_TILE,
        detectRetina: false,
      }).addTo(map);

      // Chinchetas más pequeñas al alejar: sólo se cambia una clase, sin reconstruir marcadores.
      const container = containerRef.current;
      const syncZoomClass = () => container.classList.toggle('guide-map--far', map.getZoom() <= FAR_ZOOM);
      map.on('zoomend', syncZoomClass);
      syncZoomClass();

      LRef.current = L;
      mapRef.current = map;
      groupRef.current = L.layerGroup().addTo(map);
      setReady(true);
    })();

    const markers = markersRef.current;
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      groupRef.current = null;
      userMarkerRef.current = null;
      markers.clear();
      LRef.current = null;
    };
  }, []);

  // Si el contenedor cambia de tamaño (layout del padre), recalcular
  useEffect(() => {
    if (!ready || !containerRef.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => mapRef.current?.invalidateSize());
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [ready]);

  // 2. Marcadores (se reconstruyen con filtros / categoría; NO con el activo)
  useEffect(() => {
    const L = LRef.current;
    const group = groupRef.current;
    if (!ready || !L || !group) return;

    group.clearLayers();
    const registry = markersRef.current;
    registry.clear();

    const add = (center: PublicCenter, kind: GuideIconKind, isSocial: boolean) => {
      if (!hasCoords(center) || registry.has(center.id)) return;
      const isActive = center.id === activeIdRef.current;
      const isClosed = isCenterOpenNow(center) === false;
      const w = isSocial ? SOCIAL_W : PIN_W;
      const h = isSocial ? SOCIAL_H : PIN_H;
      const base = isSocial ? 'guide-marker--social' : 'guide-marker--resource';
      const baseZ = isSocial ? 400 : isClosed ? -100 : 0;

      const icon = L.divIcon({
        className: markerClass(base, isActive, isClosed),
        iconSize: [w, h],
        iconAnchor: [w / 2, h],
        tooltipAnchor: [0, -h],
        html: pinHtml(kind),
      });

      const marker = L.marker([center.latitude, center.longitude], {
        icon,
        title: center.name,
        alt: center.name,
        keyboard: true,
        riseOnHover: true,
        zIndexOffset: isActive ? ACTIVE_Z : baseZ,
      });

      marker.on('click', () => onSelectRef.current(center));
      marker.on('keydown', (e: Leaflet.LeafletEvent) => {
        const ev = (e as Leaflet.LeafletKeyboardEvent).originalEvent;
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onSelectRef.current(center);
        }
      });
      marker.on('add', () => {
        const el = marker.getElement();
        if (el) el.setAttribute('aria-label', center.name);
      });
      marker.bindTooltip(
        `<strong>${escapeHtml(center.name)}</strong>${escapeHtml(center.address)}`,
        { direction: 'top', className: 'guide-tooltip', opacity: 0.95 }
      );
      marker.addTo(group);
      registry.set(center.id, { marker, center, baseZ });
    };

    for (const center of centers) add(center, markerKind(center, activeCategories), false);
    for (const center of socialServices) add(center, 'social', true);
  }, [ready, centers, socialServices, activeCategories]);

  // 3. Encuadre: al inicio y cuando cambia la lista filtrada (identidad de `centers`)
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;

    const pts: Array<[number, number]> = centers
      .filter(hasCoords)
      .map((c) => [c.latitude, c.longitude]);
    if (pts.length === 0) {
      for (const c of socialServices) if (hasCoords(c)) pts.push([c.latitude, c.longitude]);
    }
    if (pts.length === 0) {
      map.fitBounds(
        [
          [BARCELONA_BOUNDS.south, BARCELONA_BOUNDS.west],
          [BARCELONA_BOUNDS.north, BARCELONA_BOUNDS.east],
        ],
        { animate: false }
      );
      return;
    }
    if (pts.length === 1) {
      map.setView(pts[0], FOCUS_ZOOM, { animate: !prefersReducedMotion() });
      return;
    }
    const pad = fitPaddingRef.current ?? { top: 36, right: 36, bottom: 36, left: 36 };
    // Encuadrar el núcleo denso: unos pocos recursos lejanos no deben alejar todo el mapa.
    const core = (() => {
      if (pts.length < 10) return pts;
      const q = (arr: number[], f: number) => arr[Math.floor((arr.length - 1) * f)];
      const lats = pts.map((p) => p[0]).sort((a, b) => a - b);
      const lngs = pts.map((p) => p[1]).sort((a, b) => a - b);
      const [s0, n0, w0, e0] = [q(lats, 0.08), q(lats, 0.92), q(lngs, 0.08), q(lngs, 0.92)];
      return pts.filter(([la, ln]) => la >= s0 && la <= n0 && ln >= w0 && ln <= e0);
    })();
    map.fitBounds(L.latLngBounds(core.length > 1 ? core : pts), {
      paddingTopLeft: [pad.left, pad.top],
      paddingBottomRight: [pad.right, pad.bottom],
      maxZoom: 16,
      animate: !prefersReducedMotion(),
    });
    // socialServices intencionadamente fuera: sólo los filtros reencuadran
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, centers]);

  // 4. Recurso activo: resaltar + volar hacia él, sin reencuadrar
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;

    markersRef.current.forEach(({ marker, center, baseZ }) => {
      const isActive = center.id === activeCenterId;
      const el = marker.getElement();
      if (el) el.classList.toggle('is-active', isActive);
      marker.setZIndexOffset(isActive ? ACTIVE_Z : baseZ);
    });

    if (!activeCenterId) return;
    const entry = markersRef.current.get(activeCenterId);
    const target =
      entry?.center ??
      centers.find((c) => c.id === activeCenterId) ??
      socialServices.find((c) => c.id === activeCenterId);
    if (!target || !hasCoords(target)) return;
    // Contenedor oculto/sin tamaño → flyTo produce NaN. Simplemente centramos sin animación.
    if (!map.getSize().x || !map.getSize().y) return;
    const zoom = Math.max(map.getZoom(), FOCUS_ZOOM);
    if (prefersReducedMotion()) map.setView([target.latitude, target.longitude], zoom, { animate: false });
    else map.flyTo([target.latitude, target.longitude], zoom, { duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, activeCenterId]);

  // 5. Posición del usuario
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;

    if (!userLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      hadUserLocationRef.current = false;
      return;
    }

    const latlng = L.latLng(userLocation.lat, userLocation.lng);
    if (!userMarkerRef.current) {
      const icon = L.divIcon({
        className: 'guide-user',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        html: '<div class="guide-user__dot"></div>',
      });
      userMarkerRef.current = L.marker(latlng, {
        icon,
        title: userLabel,
        alt: userLabel,
        keyboard: false,
        interactive: true,
        zIndexOffset: USER_Z,
      })
        .bindTooltip(userLabel, { direction: 'top', offset: [0, -10], className: 'guide-tooltip' })
        .addTo(map);
    } else {
      userMarkerRef.current.setLatLng(latlng);
      userMarkerRef.current.setTooltipContent(userLabel);
      userMarkerRef.current.options.title = userLabel;
    }

    if (!hadUserLocationRef.current) {
      hadUserLocationRef.current = true;
      if (map.getSize().x && map.getSize().y) {
        const zoom = Math.max(map.getZoom(), FOCUS_ZOOM);
        if (prefersReducedMotion()) map.setView(latlng, zoom, { animate: false });
        else map.flyTo(latlng, zoom, { duration: 0.8 });
      }
    } else if (!map.getBounds().pad(-0.1).contains(latlng)) {
      map.panTo(latlng, { animate: !prefersReducedMotion() });
    }
  }, [ready, userLocation, userLabel]);

  return (
    <div
      ref={containerRef}
      className={`guide-map relative h-full w-full z-0 ${className}`}
      role="region"
      aria-label={mapLabel}
      data-testid="guide-map"
    />
  );
}
