'use client';

import React, { useMemo } from 'react';
import type { PublicCenter } from '@/backend/catalog/domain/types';
import {
  BARCELONA_BOUNDS,
  BARCELONA_DISTRICTS,
  BARCELONA_MAJOR_ROADS,
  BARCELONA_METRO_STATIONS,
} from '@/backend/shared/domain/value-objects/District';
import type { Lang } from '@/backend/shared/domain/value-objects/Policies';
import { isCenterOpenNow } from '@/lib/frontoffice/catalog-filter';
import { MapIcon } from './CategoryIcons';

interface OfflineBarcelonaMapProps {
  centers: PublicCenter[];
  socialServices: PublicCenter[];
  activeCenterId: string | null;
  selectedForPdfIds: Set<string>;
  lang: Lang;
  headerExtra?: React.ReactNode;
  onSelectCenter: (center: PublicCenter) => void;
}

const SVG_W = 760;
const SVG_H = 520;
const PAD = 24;

const COS_LAT = Math.cos((41.39 * Math.PI) / 180);
const LNG_SPAN = (BARCELONA_BOUNDS.maxLng - BARCELONA_BOUNDS.minLng) * COS_LAT;
const LAT_SPAN = BARCELONA_BOUNDS.maxLat - BARCELONA_BOUNDS.minLat;
const SCALE = Math.min((SVG_W - PAD * 2) / LNG_SPAN, (SVG_H - PAD * 2) / LAT_SPAN);
const DRAWN_W = LNG_SPAN * SCALE;
const DRAWN_H = LAT_SPAN * SCALE;
const OFFSET_X = (SVG_W - DRAWN_W) / 2;
const OFFSET_Y = (SVG_H - DRAWN_H) / 2;

function projectPoint(lat: number, lng: number): [number, number] {
  const x = OFFSET_X + (lng - BARCELONA_BOUNDS.minLng) * COS_LAT * SCALE;
  const y = OFFSET_Y + (BARCELONA_BOUNDS.maxLat - lat) * SCALE;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function polygonToPoints(poly: Array<[number, number]>): string {
  return poly.map(([lat, lng]) => projectPoint(lat, lng).join(',')).join(' ');
}

export function OfflineBarcelonaMap({
  centers,
  socialServices,
  activeCenterId,
  selectedForPdfIds,
  lang,
  headerExtra,
  onSelectCenter,
}: OfflineBarcelonaMapProps) {
  const mappedCenters = useMemo(
    () =>
      centers
        .map((center, index) => ({ center, number: index + 1 }))
        .filter(
          (item) =>
            typeof item.center.latitude === 'number' &&
            typeof item.center.longitude === 'number'
        ),
    [centers]
  );

  const centerIdSet = useMemo(() => new Set(centers.map((c) => c.id)), [centers]);

  const mappedSocial = useMemo(
    () =>
      socialServices.filter(
        (c) =>
          !centerIdSet.has(c.id) &&
          typeof c.latitude === 'number' &&
          typeof c.longitude === 'number'
      ),
    [socialServices, centerIdSet]
  );

  const legendCopy =
    lang === 'ca'
      ? {
          title: 'Mapa vectorial local de Barcelona (100% offline)',
          resource: 'Recurs numerat',
          social: 'Serveis Socials (SIS/SAIER/CUESB)',
          metro: 'Parada de Metro',
          roads: 'Eixos principals',
          openRing: 'Cercle verd = Obert ara',
        }
      : {
          title: 'Mapa vectorial local de Barcelona (100% offline)',
          resource: 'Recurso numerado',
          social: 'Servicios Sociales (SIS/SAIER/CUESB)',
          metro: 'Parada de Metro',
          roads: 'Ejes principales',
          openRing: 'Anillo verde = Abierto ahora',
        };

  return (
    <div
      className="rounded-2xl border border-arrels-border bg-white overflow-hidden shadow-sm"
      data-testid="offline-barcelona-map"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-arrels-border bg-arrels-soft px-3.5 py-2">
        <span className="text-xs font-bold text-arrels-ink flex items-center gap-1.5">
          <MapIcon className="h-4 w-4 text-arrels-primary" />
          {legendCopy.title}
        </span>
        <div className="flex items-center gap-2.5">
          {headerExtra}
          <span className="tabular-nums text-xs font-bold text-arrels-dark">
            {mappedCenters.length} / {centers.length}
          </span>
        </div>
      </div>

      <div className="relative bg-[#F7F3F1]">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto max-h-[680px] block select-none"
          role="img"
          aria-label={legendCopy.title}
        >
          {/* Fondo mar / ciudad */}
          <rect x={0} y={0} width={SVG_W} height={SVG_H} fill="#F5EFEA" />

          {/* Polígonos de los 10 distritos */}
          {BARCELONA_DISTRICTS.map((district) => {
            const [cx, cy] = projectPoint(district.centroid[0], district.centroid[1]);
            return (
              <g key={district.id}>
                <polygon
                  points={polygonToPoints(district.polygon)}
                  fill="#FFFFFF"
                  stroke="#C9B0A7"
                  strokeWidth={1.4}
                />
                <text
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#6E5A54"
                  letterSpacing="0.4"
                >
                  {district.name.toUpperCase()}
                </text>
              </g>
            );
          })}

          {/* Ejes viarios principales */}
          {BARCELONA_MAJOR_ROADS.map((road) => {
            const d = road.points
              .map(([lat, lng], idx) => {
                const [px, py] = projectPoint(lat, lng);
                return `${idx === 0 ? 'M' : 'L'}${px} ${py}`;
              })
              .join(' ');
            const mid = road.points[Math.floor(road.points.length / 2)];
            const [lx, ly] = projectPoint(mid[0], mid[1]);
            return (
              <g key={road.name}>
                <path
                  d={d}
                  fill="none"
                  stroke="#B3988F"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <text
                  x={lx}
                  y={ly - 4}
                  textAnchor="middle"
                  fontSize="8"
                  fill="#7A625B"
                >
                  {road.name}
                </text>
              </g>
            );
          })}

          {/* Paradas de metro de referencia */}
          {BARCELONA_METRO_STATIONS.map((station) => {
            const [mx, my] = projectPoint(station.lat, station.lng);
            return (
              <g key={station.name} aria-hidden="true">
                <rect
                  x={mx - 5}
                  y={my - 5}
                  width={10}
                  height={10}
                  rx={2}
                  fill="#17A2B8"
                  stroke="#FFFFFF"
                  strokeWidth={1}
                />
                <text
                  x={mx}
                  y={my + 2.5}
                  textAnchor="middle"
                  fontSize="6.5"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  M
                </text>
                <text
                  x={mx + 7}
                  y={my + 2.5}
                  fontSize="7"
                  fill="#117A8B"
                  fontWeight="600"
                >
                  {station.name}
                </text>
              </g>
            );
          })}

          {/* Marcadores Servicios Sociales (cuadrado [S]) */}
          {mappedSocial.map((center) => {
            const [sx, sy] = projectPoint(center.latitude!, center.longitude!);
            const isActive = center.id === activeCenterId;
            return (
              <g
                key={`ss-${center.id}`}
                role="button"
                tabIndex={0}
                aria-label={`[${center.socialServicesBlock}] ${center.name}`}
                className="cursor-pointer"
                onClick={() => onSelectCenter(center)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectCenter(center);
                  }
                }}
              >
                <rect
                  x={sx - (isActive ? 11 : 9)}
                  y={sy - (isActive ? 11 : 9)}
                  width={isActive ? 22 : 18}
                  height={isActive ? 22 : 18}
                  rx={3}
                  fill="#1D1D1B"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                <text
                  x={sx}
                  y={sy + 3.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  S
                </text>
                <title>{`[${center.socialServicesBlock}] ${center.name}`}</title>
              </g>
            );
          })}

          {/* Marcadores numerados de recursos directos */}
          {mappedCenters.map(({ center, number }) => {
            const [cx, cy] = projectPoint(center.latitude!, center.longitude!);
            const isActive = center.id === activeCenterId;
            const isPdfSelected = selectedForPdfIds.has(center.id);
            const openState = isCenterOpenNow(center);
            const r = isActive ? 13 : 10.5;
            const label = String(number);

            return (
              <g
                key={center.id}
                role="button"
                tabIndex={0}
                aria-label={`#${number} ${center.name}`}
                className="cursor-pointer"
                onClick={() => onSelectCenter(center)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectCenter(center);
                  }
                }}
              >
                {openState === true && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r + 3}
                    fill="none"
                    stroke="#28A745"
                    strokeWidth={2}
                  />
                )}
                {isPdfSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r + 5}
                    fill="none"
                    stroke="#1D1D1B"
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={isActive ? '#481102' : '#8A2003'}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                <text
                  x={cx}
                  y={cy + 3.5}
                  textAnchor="middle"
                  fontSize={label.length >= 3 ? '7.5' : '9'}
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  {label}
                </text>
                <title>{`#${number} ${center.name} (${center.address})`}</title>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Leyenda accesible */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-arrels-border bg-white px-3 py-2 text-xs text-arrels-ink">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-arrels-primary text-[10px] font-bold text-white">
            1
          </span>
          {legendCopy.resource}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-arrels-ink text-[10px] font-bold text-white">
            S
          </span>
          {legendCopy.social}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-arrels-info text-[9px] font-bold text-white">
            M
          </span>
          {legendCopy.metro}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full border-2 border-arrels-success bg-arrels-primary" />
          {legendCopy.openRing}
        </span>
      </div>
    </div>
  );
}
