'use client';

import React, { useId, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { getTransportIcon } from '@/lib/constants/placeIcons';
import { formatBudget, formatDuration, isUnrealisticLeg } from '@/lib/utils/format';
import { confirmedScheduleLabel, fareLabel, isEstimatedTravel, legLabel } from '@/lib/itinerary/factLabels';
import type { TransportRoute, TransportType } from '@/lib/types/itinerary';
import FactChip from './FactChip';

interface TransitInfoProps {
  mode: TransportType;
  duration: number | null;  // 분
  distance?: number | null; // km
  cost?: number | null; // 원
  departure?: 'lodging' | 'intercity';
  /** 노선·시간표가 아니라 거리로 추정한 시간인지 */
  estimated?: boolean;
  /** 경로 엔진이 확인한 탈 것·정류장·시각·요금. 없으면 시간·거리만 보인다. */
  route?: TransportRoute | null;
}

export const MODE_LABEL: Record<TransportType, string> = {
  CAR: '차로',
  WALK: '걸어서',
  BUS: '버스로',
  SUBWAY: '지하철로',
  TRAIN: '열차로',
  TAXI: '택시로',
  BIKE: '자전거로',
  FLIGHT: '비행기로',
  DRIVE: '차로',
  FERRY: '배로',
};

const TIMETABLE_MODES = new Set<TransportType>(['BUS', 'TRAIN', 'SUBWAY', 'FERRY', 'FLIGHT']);

export default function TransitInfo({ mode, duration, distance, cost, departure, estimated = false, route }: TransitInfoProps) {
  const [open, setOpen] = useState(false);
  const legsId = useId();
  const IconComponent = getTransportIcon(mode);
  const isUnrealistic = isUnrealisticLeg(mode, distance);
  const fare = fareLabel(route?.fare);
  const scheduleLabel = confirmedScheduleLabel(route);
  const rides = route?.legs.filter((leg) => leg.mode !== 'WALK') ?? [];
  const scheduleConfirmed = scheduleLabel != null;
  const needsScheduleCheck = !route?.unreachable && !scheduleConfirmed
    && (TIMETABLE_MODES.has(mode) || route?.basis === 'UNVERIFIED_SCHEDULE');
  const isEstimate = isEstimatedTravel(route, estimated) || needsScheduleCheck;
  const modeLabel = needsScheduleCheck && rides.length === 0 && ['BUS', 'SUBWAY'].includes(mode)
    ? '대중교통으로' : MODE_LABEL[mode];
  const label = departure === 'intercity' ? `${MODE_LABEL[mode]} 도시 이동 ·` : modeLabel;
  const durationLabel = duration != null ? `${isEstimate ? '약 ' : ''}${formatDuration(duration)}` : null;
  const distanceLabel = distance != null ? distance.toFixed(1) + 'km' : null;
  const facts = needsScheduleCheck
    ? { text: '예상 이동 · 시간표 확인 필요', tone: 'unknown' as const, hint: '여행일 운행 여부를 확인해 주세요.' }
    : scheduleLabel ?? (isEstimate && !route?.unreachable ? { text: '예상 이동', tone: 'estimated' as const } : null);

  return (
    <div className="py-2 pl-1 text-xs font-semibold text-muted-2">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {React.createElement(IconComponent, { size: 15, 'aria-hidden': 'true' })}
      {departure === 'lodging' && <span>숙소에서 출발</span>}
      <span className="tabular-nums">
        {label}{durationLabel && ` ${durationLabel}`}
        {distance != null && (departure === 'intercity'
          ? ` (${Math.round(distance)}km)` : ` · ${distanceLabel}`)}
      </span>
      {mode === 'TAXI' && <span>배차 가능 여부 미확인</span>}
      {mode === 'DRIVE' && <span>렌터카 예약 여부 미확인</span>}
      {isUnrealistic && (
        <span
          className="inline-flex items-center gap-1 text-warn-fg"
          title="이동 거리가 비정상적으로 큽니다. 장소 위치 정보가 정확하지 않을 수 있어요."
        >
          <AlertTriangle size={12} aria-hidden="true" />
          위치 확인 필요
        </span>
      )}
      {route?.unreachable && <span className="text-warn-fg">그 시각엔 갈 수 없어요</span>}
      {fare && <FactChip label={fare} />}
      {!route?.fare && cost != null && cost > 0 && <span>요금 약 {formatBudget(cost)}원</span>}
      {facts && <FactChip label={facts} />}
      {scheduleConfirmed && route?.transfers != null && route.transfers > 0 && <span>환승 {route.transfers}회</span>}
      {rides.length > 0 && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
          aria-expanded={open}
          aria-controls={legsId}
          aria-label={`${MODE_LABEL[mode] ?? '이동'} 가는 경로 ${open ? '접기' : '자세히 보기'}`}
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
