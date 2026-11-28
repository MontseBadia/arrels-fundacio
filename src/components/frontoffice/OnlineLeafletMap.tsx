'use client';

import React, { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import type { Map as LeafletMap, LayerGroup } from 'leaflet';
import type { PublicCenter } from '@/backend/catalog/domain/types';
import { getDistrictName } from '@/backend/shared/domain/value-objects/District';
import type { Lang } from '@/backend/shared/domain/value-objects/Policies';
import { isCenterOpenNow } from '@/lib/frontoffice/catalog-filter';
import { MapPinIcon } from './CategoryIcons';

interface OnlineLeafletMapProps {
  centers: PublicCenter[];
  socialServices: PublicCenter[];
  activeCenterId: string | null;
  selectedForPdfIds: Set<string>;
  lang: Lang;
  headerExtra?: React.ReactNode;
  onSelectCenter: (center: PublicCenter) => void;
}

const BARCELONA_CENTER: [number, number] = [41.3874, 2.1686];

export function OnlineLeafletMap({
  centers,
  socialServices,
  activeCenterId,
  selectedForPdfIds,
  lang,
  headerExtra,
  onSelectCenter,
}: OnlineLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerGroupRef = useRef<LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const onSelectRef = useRef(onSelectCenter);
  onSelectRef.current = onSelectCenter;

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import('leaflet');
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: BARCELONA_CENTER,
        zoom: 13,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
      setMapReady(true);
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !layerGroupRef.current) return;
    let cancelled = false;

    async function syncMarkers() {
      const L = await import('leaflet');
      if (cancelled || !layerGroupRef.current || !mapRef.current) return;

      const group = layerGroupRef.current;
      group.clearLayers();

      const centerIds = new Set(centers.map((c) => c.id));
      const boundsPoints: Array<[number, number]> = [];

      // Marcadores Servicios Sociales siempre fijados en el mapa (SIS / SAIER / CUESB)
      for (const center of socialServices) {
        if (centerIds.has(center.id)) continue;
        if (typeof center.latitude !== 'number' || typeof center.longitude !== 'number') continue;

        const isActive = center.id === activeCenterId;
        const label =
          center.socialServicesBlock !== 'none' ? center.socialServicesBlock : 'SS';
        const pillWidth = Math.max(46, label.length * 9 + 22);
        const icon = L.divIcon({
          className: 'arrels-leaflet-marker',
          iconSize: [pillWidth, 26],
          iconAnchor: [pillWidth / 2, 13],
          html: `<div style="height:26px;padding:0 8px;border-radius:9999px;background:${isActive ? '#8A2003' : '#1D1D1B'};color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.38);display:inline-flex;align-items:center;justify-content:center;gap:5px;font-weight:700;font-size:11px;line-height:1;font-family:Verdana,sans-serif;white-space:nowrap;" title="[${label}] ${center.name.replace(/"/g, '&quot;')}"><span style="width:6px;height:6px;border-radius:9999px;background:#FAF3F0;display:inline-block;"></span><span>${label}</span></div>`,
        });

        const marker = L.marker([center.latitude, center.longitude], {
          icon,
          zIndexOffset: 500,
          title: `[${label}] ${center.name}`,
          alt: `[${label}] ${center.name}`,
        });
        marker.on('click', () => onSelectRef.current(center));
        marker.bindTooltip(
          `<strong>[${label}] ${center.name}</strong><br/>${center.address}${center.publicPhone ? ` · ${center.publicPhone}` : ''}`,
          { direction: 'top', offset: [0, -12] }
        );
        marker.addTo(group);
        boundsPoints.push([center.latitude, center.longitude]);
      }

      // Marcadores numerados para recursos filtrados
      centers.forEach((center, index) => {
        if (typeof center.latitude !== 'number' || typeof center.longitude !== 'number') return;
        const num = index + 1;
        const isActive = center.id === activeCenterId;
        const isPdfSelected = selectedForPdfIds.has(center.id);
        const openState = isCenterOpenNow(center);
        const size = isActive ? 34 : 28;
        const bg = isActive ? '#481102' : '#8A2003';
        const ring =
          openState === true
            ? 'box-shadow:0 0 0 2px #28A745, 0 2px 6px rgba(0,0,0,0.35);'
            : 'box-shadow:0 2px 6px rgba(0,0,0,0.35);';
        const borderStyle = isPdfSelected ? '2px dashed #1D1D1B' : '2px solid #FFFFFF';

        const icon = L.divIcon({
          className: 'arrels-leaflet-marker',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#FFFFFF;border:${borderStyle};${ring}display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;font-family:Verdana,sans-serif;" title="#${num} ${center.name.replace(/"/g, '&quot;')}">${num}</div>`,
        });

        const marker = L.marker([center.latitude, center.longitude], {
          icon,
          title: `#${num} ${center.name}`,
          alt: `#${num} ${center.name}`,
        });
        marker.on('click', () => onSelectRef.current(center));
        marker.bindTooltip(
          `<strong>#${num} ${center.name}</strong><br/>${center.address} · ${getDistrictName(center.district)}`,
          { direction: 'top', offset: [0, -12] }
        );
        marker.addTo(group);
        boundsPoints.push([center.latitude, center.longitude]);
      });

      if (boundsPoints.length > 0 && !activeCenterId) {
        const bounds = L.latLngBounds(boundsPoints);
        mapRef.current.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 });
      }
    }

    syncMarkers();

    return () => {
      cancelled = true;
    };
  }, [mapReady, centers, socialServices, activeCenterId, selectedForPdfIds]);

  const headerText =
    lang === 'ca'
      ? 'Mapa interactiu de Barcelona (OpenStreetMap)'
      : 'Mapa interactivo de Barcelona (OpenStreetMap)';

  return (
    <div
      className="rounded-2xl border border-arrels-border bg-white overflow-hidden shadow-sm"
      data-testid="online-leaflet-map"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-arrels-border bg-arrels-soft px-3.5 py-2 text-xs font-bold text-arrels-ink">
        <span className="flex items-center gap-1.5">
          <MapPinIcon className="h-4 w-4 text-arrels-primary" />
          {headerText}
        </span>
        <div className="flex items-center gap-2.5">
          {headerExtra}
          <span className="tabular-nums font-bold text-arrels-dark">{centers.length}</span>
        </div>
      </div>
      <div
        ref={containerRef}
        className="w-full h-[520px] sm:h-[600px] lg:h-[calc(100vh-245px)] lg:min-h-[540px] lg:max-h-[760px] bg-arrels-surface z-0"
        aria-label={headerText}
      />
    </div>
  );
}
