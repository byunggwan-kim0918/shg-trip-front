'use client';

import { useEffect } from 'react';
import { CircleMarker, MapContainer, Tooltip, useMap } from 'react-leaflet';
import MapBase, { ResizeSync, TILE_MAX_ZOOM } from '@/components/common/MapBase';
import { useAppStore } from '@/lib/stores';
import type { PlanPlace } from '@/lib/trips/planPlaces';

function FitPlaces({ pins }: { pins: PlanPlace[] }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => map.fitBounds(pins.map(place => [place.lat, place.lng]), {
      padding: [36, 40], maxZoom: 14, animate: false,
    });
    fit();
    map.on('resize', fit);
    return () => { map.off('resize', fit); };
  }, [pins, map]);
  return null;
}

// 아직 방문 순서가 없는 장소라 번호나 경로를 그리지 않는다.
export default function DraftMap({ pins }: { pins: PlanPlace[] }) {
  const isDark = useAppStore(s => s.theme === 'dark');
  return (
    <MapContainer center={[pins[0].lat, pins[0].lng]} zoom={13} maxZoom={TILE_MAX_ZOOM}
      scrollWheelZoom={false} zoomControl={false} dragging={false} doubleClickZoom={false}
      touchZoom={false} boxZoom={false} keyboard={false} className="z-0 h-full w-full">
      <MapBase isDark={isDark} />
      <ResizeSync />
      <FitPlaces pins={pins} />
      {pins.map(place => (
        <CircleMarker key={place.name} center={[place.lat, place.lng]} radius={7}
          pathOptions={{ color: 'var(--print-paper)', weight: 3, fillColor: 'var(--print-navy)', fillOpacity: 1 }}>
          <Tooltip permanent={pins.length === 1} direction="top" offset={[0, -7]}>{place.name}</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
