import Boarding from './Boarding';
import { BOARDING_MS, useJourney, useMilestone, useReducedMotion, useVehicle } from './useJourney';
import Milestone from './Milestone';
import Scenery, { Visitor } from './Scenery';
import Vehicles from './Vehicles';
import styles from './journey.module.css';

type Props = {
  jobId: string;
  city: string;
  country?: string;
  progress: number;
  arriving: boolean;
};

const frame = { viewBox: '-1000 0 3000 300', preserveAspectRatio: 'xMidYMax slice', className: styles.scene };

export default function Journey({ jobId, city, country, progress, arriving }: Props) {
  const { vehicle, alternative } = useVehicle(jobId, city, country);
  const reduced = useReducedMotion();
  const moment = useJourney(vehicle, reduced, alternative !== null);
  const action = arriving && !reduced ? 'wave' : moment;
  const parked = action === 'boarding' || action === 'door' || action === 'ducks';
  const milestone = useMilestone(progress, reduced);
  return (
    <div className={styles.journey} aria-hidden="true" data-vehicle={vehicle}
      style={{ '--boarding-duration': BOARDING_MS + 'ms' } as React.CSSProperties}
      data-parked={parked} data-moment={action} data-reduced={reduced}>
      <svg {...frame}><Scenery city={city} vehicle={vehicle} /></svg>
      <div className={styles.progress}>
        {milestone > 0 && <Milestone vehicle={vehicle} value={milestone} />}
      </div>
      <svg {...frame}>
        <Vehicles vehicle={vehicle} moment={action} />
        {action === 'boarding' && alternative && <Boarding vehicle={vehicle} alternative={alternative} />}
        <Visitor moment={action} />
      </svg>
    </div>
  );
}
