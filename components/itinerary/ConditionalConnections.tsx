const EVIDENCE = {
  TIMETABLE_UNVERIFIED: '참고 시간표가 있으나 여행일 운행은 미확인',
  LOOKUP_INCOMPLETE: '교통 조회 미완료',
  NOT_COVERED: '이 구간을 확인할 교통 데이터 없음',
  NO_EVIDENCE: '이동시간 추정만 있음',
} as const;

export interface ConditionalConnection {
  evidence: keyof typeof EVIDENCE;
  date: string;
  from: string | null;
  to: string;
  proposedArrival: string;
  latestArrival: string;
  departure: boolean;
}

export default function ConditionalConnections({ connections }: { connections: ConditionalConnection[] }) {
  return (
    <ul aria-label="확인이 필요한 이동" className="mt-4 space-y-2 text-left">
      {connections.map((connection, index) => (
        <li key={index} className="rounded-lg border border-card-border px-3 py-2 text-[13px] text-text-2">
          <div className="font-semibold text-foreground">
            {connection.date} {connection.from ? `${connection.from} → ` : ''}{connection.to}
          </div>
          <div>{EVIDENCE[connection.evidence]}</div>
          <div>계획상 도착 {connection.proposedArrival} · {connection.departure ? '출발편 수속' : '예약'} 마감 {connection.latestArrival}</div>
        </li>
      ))}
    </ul>
  );
}
