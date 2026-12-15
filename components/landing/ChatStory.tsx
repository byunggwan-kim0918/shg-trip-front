'use client';

import Image from 'next/image';
import { useId, useState } from 'react';
import { BedDouble, Landmark, LockKeyhole, MapPin, Moon, ShoppingBag, TrainFront, Users, Utensils, Waves } from 'lucide-react';
import { TripAvatar } from '@/components/common/TripMascot';
import { CHAT_EXAMPLES, visitsForScene, type ChatExample } from './chatExamples';
import useChatMotion from './useChatMotion';
import styles from './landing.module.css';

const ICONS = {
  waves: Waves, market: ShoppingBag, pin: MapPin, train: TrainFront,
  food: Utensils, moon: Moon, museum: Landmark, hotel: BedDouble,
};

type Stop = ReturnType<typeof visitsForScene>[number];

function TicketRow({ stop, timed, hidden }: { stop: Stop; timed: boolean; hidden: boolean }) {
  const { icon, label, time, detail, fixed, changed } = stop;
  const Icon = ICONS[icon];
  const showTime = timed || fixed;
  return (
    <div className={styles.ticketRow} aria-hidden={hidden} data-fixed={!!fixed} data-highlight={fixed || changed}>
      <div className={styles.roll}>
        {!fixed && <span aria-hidden={timed}>미정</span>}
        <time aria-hidden={!showTime}>{time}</time>
      </div>
      <Icon size={18} aria-hidden />
      <b>{label}</b>
      <span aria-hidden={!showTime}>{fixed && <LockKeyhole size={14} aria-hidden />}{detail}</span>
    </div>
  );
}

function Ticket({ example, scene }: { example: ChatExample; scene: number }) {
  const { city, photo, company, day } = example;
  const draft = visitsForScene(example, 3);
  const final = visitsForScene(example, 4);
  return (
    <article className={styles.ticket} aria-label="대화에 따라 바뀌는 일정">
      <header>
        <Image src={photo} alt="" fill unoptimized />
        <div>
          <h3>{city}</h3>
          <p>12. 19 (토) – 12. 20 (일)<span><Users size={17} aria-hidden /> 2명</span></p>
        </div>
      </header>
      <div className={styles.roll}>
        <div className={styles.ticketDay} aria-hidden={scene !== 0}>
          <b>{company}, 1박 2일</b><span>12월</span>
        </div>
        <div className={styles.ticketDay} aria-hidden={scene === 0}>
          <b>{day === 1 ? '토요일 일정' : '일요일 일정'}</b><span>12월 {18 + day}일</span>
        </div>
      </div>
      <div className={styles.ticketBody}>
        <div className={styles.ticketDates} aria-hidden={scene >= 2}>
          <p data-current={scene === 1 && day === 1}><strong>19</strong>토요일<b>{city} 도착</b></p>
          <p data-current={scene === 1 && day === 2}><strong>20</strong>일요일<b>돌아가는 날</b></p>
        </div>
        <ol className={styles.ticketStops} aria-hidden={scene < 2} aria-live="polite" aria-atomic="true">
          {draft.map((stop, index) => {
            const next = final[index];
            const swap = stop.id !== next.id || stop.time !== next.time || next.changed;
            return (
              <li key={stop.id} className={styles.roll}>
                <TicketRow stop={stop} timed={scene >= 3} hidden={swap && scene === 4} />
                {swap && <TicketRow stop={next} timed hidden={scene < 4} />}
              </li>
            );
          })}
        </ol>
      </div>
    </article>
  );
}

export default function ChatStory() {
  const [example, setExample] = useState(CHAT_EXAMPLES[0]);
  const { city, conversation } = example;
  const { sectionRef, pinRef, messagesRef, scene } = useChatMotion(city);
  const statusId = useId();

  return (
    <section className={styles.chatStory} ref={sectionRef} id="chat" aria-labelledby={statusId}>
      <div className={styles.chatPin} ref={pinRef}>
        <div className={styles.chatGrid} data-scene={scene}>
          <div>
            <div className={styles.demoHead}>
              <h2 className={styles.demoLabel} id={statusId}>대화 예시</h2>
              <div role="group" aria-label="대화 도시 선택">
                {CHAT_EXAMPLES.map((item) => (
                  <button type="button" key={item.city} aria-label={`${item.city} 대화`}
                    aria-pressed={item === example} onClick={() => setExample(item)}>{item.city}</button>
                ))}
              </div>
            </div>
            <div className={styles.messageWindow}>
              <ol className={styles.messages} ref={messagesRef} key={city}>
                {conversation.map((message, index) => (
                  <li key={message} data-speaker={index % 2 ? 'guide' : 'traveler'}
                    aria-hidden={index > scene} data-past={index < scene - 1}>
                    {index % 2 === 1 && <TripAvatar />}
                    <p><span className="sr-only">{index % 2 ? 'SHG trip ' : '여행자 '}</span>{message}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className={styles.sceneMeter} aria-hidden>
              <span style={{ transform: `scaleX(${(scene + 1) / conversation.length})` }} />
            </div>
          </div>
          <Ticket example={example} scene={scene} />
        </div>
      </div>
    </section>
  );
}
