'use client';

import React, { useId, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { getTransportIcon } from '@/lib/constants/placeIcons';
import { formatBudget, formatDuration, isUnrealisticLeg } from '@/lib/utils/format';
import { clockOf, fareLabel, hasConfirmedSchedule, isApproximateLeg, legLabel, needsScheduleCheck } from '@/lib/itinerary/factLabels';
import type { TransportRoute, TransportType } from '@/lib/types/itinerary';
import FactChip from './FactChip';
import styles from './timeline.module.css';

interface TransitInfoProps {
  onRail?: boolean;
  mode: TransportType;
  duration: number | null;  // 분
  distance?: number | null; // km
  cost?: number | null; // 원
  origin?: string;
  intercity?: boolean;
  /** 노선·시간표가 아니라 거리로 추정한 시간인지 */
  estimated?: boolean;
  /** 경로 엔진이 확인한 탈 것·정류장·시각·요금. 없으면 시간·거리만 보인다. */
  route?: TransportRoute | null;
}

export const MODE_LABEL: Record<TransportType, string> = {
  CAR: '차',
  WALK: '도보',
  BUS: '버스',
  SUBWAY: '지하철',
  TRAIN: '열차',
  TAXI: '택시',
  BIKE: '자전거',
  FLIGHT: '비행기',
  DRIVE: '차',
  FERRY: '배',
};

export default function TransitInfo({ onRail, mode, duration, distance, cost, origin, intercity, estimated = false, route }: TransitInfoProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const legsId = useId();
  const IconComponent = getTransportIcon(mode);
  const isUnrealistic = isUnrealisticLeg(mode, distance);
  const fare = fareLabel(route?.fare);
  const rides = route?.legs.filter((leg) => leg.mode !== 'WALK') ?? [];
  const scheduleConfirmed = hasConfirmedSchedule(route);
  const legs = route?.legs ?? [];
  const waitMinutes = scheduleConfirmed ? route?.waitMinutes ?? 0 : 0;
  const hasDetails = legs.length > 1 || waitMinutes > 0 || legs.some((leg) =>
    Boolean(leg.line || leg.from || leg.to ||
      (scheduleConfirmed && (clockOf(leg.departAt) || clockOf(leg.arriveAt)))),
  );
  const open = detailsOpen && hasDetails;
  const isEstimate = isApproximateLeg(mode, route, estimated);
  const scheduleNeedsCheck = needsScheduleCheck(mode, route);
  const modeLabel = scheduleNeedsCheck && rides.length === 0 && ['BUS', 'SUBWAY'].includes(mode)
    ? '대중교통' : MODE_LABEL[mode];
  const label = intercity ? `도시 이동 · ${MODE_LABEL[mode]}` : modeLabel;
  const durationLabel = duration == null ? null
    : isEstimate ? `약 ${formatDuration(duration)}` : formatDuration(duration);
  const distanceLabel = distance != null ? distance.toFixed(1) + 'km' : null;

  return (
    <div className={onRail ? styles.transit : "py-2 pl-2.5 text-[13px] font-medium text-muted"}>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {React.createElement(IconComponent, { size: 16, className: onRail ? styles.transportIcon : 'text-accent', 'aria-hidden': 'true' })}
      {origin && <span className="[overflow-wrap:anywhere]">{origin}에서 출발</span>}
      <span className="tabular-nums">
        {label}{durationLabel && ` ${durationLabel}`}
        {distance != null && (intercity
          ? ` (${Math.round(distance)}km)` : ` · ${distanceLabel}`)}
      </span>
      {isUnrealistic && (
        <span
          className="inline-flex items-center gap-1 text-warn-fg"
          title="이동 거리가 비정상적으로 큽니다. 장소 위치 정보가 정확하지 않을 수 있어요."
        >
          <AlertTriangle size={12} aria-hidden="true" />
          위치 확인 필요
        </span>
      )}
      {scheduleNeedsCheck && <span>시간표 확인 필요</span>}
      {route?.unreachable && <span className="text-warn-fg">그 시각엔 갈 수 없어요</span>}
      {fare && <FactChip label={fare} />}
      {!route?.fare && cost != null && cost > 0 && <span>요금 약 {formatBudget(cost)}원</span>}
      {scheduleConfirmed && route?.transfers != null && route.transfers > 0 && <span>환승 {route.transfers}회</span>}
      {hasDetails && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setDetailsOpen((v) => !v); }}
          aria-expanded={open}
          aria-controls={open ? legsId : undefined}
          aria-label={`${MODE_LABEL[mode] ?? '이동'} 경로 ${open ? '접기' : '자세히 보기'}`}
          className="inline-flex items-center gap-0.5 text-accent-weak-fg hover:underline"
        >
          경로 {open ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
        </button>
      )}
    </div>
      {open && route && (
        <ol id={legsId} className="mt-1.5 space-y-0.5 border-l border-card-border pl-3 font-medium text-text-2">
          {route.legs.map((leg, i) => (
            <li key={`${leg.departAt}-${i}`} className="tabular-nums">{legLabel(leg, scheduleConfirmed)}</li>
          ))}
          {scheduleConfirmed && route.waitMinutes != null && route.waitMinutes > 0 && (
            <li className="text-muted-2">기다림 {route.waitMinutes}분 포함</li>
          )}
        </ol>
      )}
    </div>
  );
}
