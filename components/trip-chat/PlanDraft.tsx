import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, Footprints, MapPin, Users } from 'lucide-react';
import type { TripChatRow } from '@/lib/types/tripChat';
import type { PlanPlaces } from '@/lib/trips/planPlaces';
import { buildPlanDraft } from './buildPlanDraft';
import { settlePhoto } from './photoMotion';
import { destinationPhoto } from './travelIdeas';
import styles from './planDraft.module.css';

const DraftMap = dynamic(() => import('./DraftMap'), { ssr: false });

interface Props {
  rows: TripChatRow[];
  places: PlanPlaces;
  pendingCity?: string;
}

export default function PlanDraft({ rows, places, pendingCity }: Props) {
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState({ rows, latest: rows.filter(row => row.filled).at(-1) });
  if (snapshot.rows !== rows) {
    const latest = rows.filter(row => row.filled && !snapshot.rows.some(old =>
      old.filled && old.slot === row.slot && old.value === row.value)).at(-1);
    setSnapshot({ rows, latest: latest ?? rows.filter(row => row.filled).at(-1) });
  }

  const { city, name, dates, meta, stops, pins } = useMemo(
    () => buildPlanDraft(rows.filter(row => row.filled), places), [rows, places]);
  const photoKey = pendingCity ?? name;
  const photo = destinationPhoto(photoKey);
  const latest = snapshot.latest;
  const detail = latest?.slot === 'CITY' ? dates?.value : latest?.value;
  const cover = photo && (
    <span key={photoKey} className={styles.cover} ref={el => settlePhoto(photoKey, el)}>
      <Image src={photo} alt="" fill unoptimized loading="eager" />
    </span>
  );

  return (
    <section className={styles.plan} aria-label="지금까지 정한 내용" data-open={open}>
      <button type="button" aria-expanded={open} aria-controls="trip-draft" className={styles.compact}
        disabled={!!pendingCity} onClick={() => setOpen(v => !v)}>
        {photo && <span className={styles.thumbnail} ref={el => settlePhoto(photoKey, el)}>
          <Image src={photo} alt="" fill unoptimized />
        </span>}
        <span>
          <strong>{city || '여행 일정'}</strong>
          {detail && <span key={detail} className="shg-rise-in">{detail}</span>}
        </span>
        <ChevronDown size={18} aria-hidden />
      </button>
      <div id="trip-draft" className={styles.sheet}>
        <div className={styles.heading}>
          {cover}
          {!pendingCity && <h2 key={city} className="shg-rise-in">{city || '여행 일정'}</h2>}
          {dates && <p key={dates.value} className="shg-rise-in"><CalendarDays size={17} aria-hidden />{dates.value}</p>}
          {meta.length > 0 && <div className={styles.meta}>{meta.map(({ slot, value, label }) => (
            <p className="shg-rise-in" key={slot + value}>
              {slot === 'COMPANY' ? <Users size={17} aria-hidden /> : <Footprints size={17} aria-hidden />}
              <span className="sr-only">{label}</span>{value}
            </p>
          ))}</div>}
        </div>
        {stops.length > 0 && <ol className={styles.facts}>
          {stops.map(({ slot, label, value, date, time }, index) => (
            <li key={`${slot}-${index}-${value}-${time}-${date}`} className="shg-rise-in">
              <span>{time ? <>{date && <span>{date}</span>}<time>{time}</time></> : label}</span>
              <strong>{value}</strong>
            </li>
          ))}
        </ol>}
        {pins.length > 0 && <figure className={styles.location}>
          <div><DraftMap pins={pins} /></div>
          <figcaption><MapPin size={15} aria-hidden />{pins.map(p => p.name).join(' · ')}</figcaption>
        </figure>}
      </div>
    </section>
  );
}
