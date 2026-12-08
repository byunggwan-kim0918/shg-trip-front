export interface ConditionalConnection {
  evidence: 'TIMETABLE_UNVERIFIED' | 'LOOKUP_INCOMPLETE' | 'NOT_COVERED' | 'NO_EVIDENCE';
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
          <div>계획상 도착 {connection.proposedArrival} · {connection.departure ? '출발편 수속' : '예약'} 마감 {connection.latestArrival}</div>
        </li>
      ))}
    </ul>
  );
}
