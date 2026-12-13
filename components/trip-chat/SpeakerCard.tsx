import { TripAvatar } from '@/components/common/TripMascot';

export default function SpeakerCard({ children, labelledBy }: { children: React.ReactNode; labelledBy: string }) {
  return (
    <section aria-labelledby={labelledBy} className="shg-turn-in pb-3">
      <div className="mb-2 [--avatar-size:48px]"><TripAvatar /></div>
      {children}
    </section>
  );
}
