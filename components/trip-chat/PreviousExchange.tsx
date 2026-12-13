import type { TripChatExchange } from '@/lib/types/tripChat';

/** 최근 문답을 위에 남긴다. 전체 대화는 "답변 모아보기"에서 본다. */
export default function PreviousExchange({ exchange }: { exchange: TripChatExchange }) {
  return (
    <div className="mb-8">
      <p className="shg-backdrop-in mb-4 text-base leading-relaxed text-muted [overflow-wrap:anywhere]">{exchange.question}</p>
      <div className="flex justify-end">
        <p className="shg-bubble-in max-w-[91%] whitespace-pre-wrap rounded-[20px_20px_5px_20px] bg-accent px-[18px] py-3 text-base leading-relaxed text-accent-fg [overflow-wrap:anywhere] sm:max-w-[84%]">
          {exchange.answer}
        </p>
      </div>
    </div>
  );
}
