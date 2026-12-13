import { TripAvatar } from '@/components/common/TripMascot';

export default function ThinkingBubble() {
  return (
    <div className="shg-turn-in flex items-center gap-2.5 [--avatar-size:48px]">
      <TripAvatar />
      <span className="sr-only">답변을 정리하고 있어요</span>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          className="size-1.5 rounded-full bg-accent motion-safe:[animation:shg-blink_1.2s_ease-in-out_infinite]"
          style={{ animationDelay: `${i * 0.18}s` }}
        />
      ))}
    </div>
  );
}
