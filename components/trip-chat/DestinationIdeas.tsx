import Image from 'next/image';
import { ArrowUpLeft, Check } from 'lucide-react';
import { destinationIdeas } from './travelIdeas';
import { thumbnail } from './chatPhotos.mjs';
import styles from './tripChat.module.css';

interface Props {
  disabled: boolean;
  value: string;
  onPick: (answer: string) => void;
}

export default function DestinationIdeas({ disabled, value, onPick }: Props) {
  return (
    <div className={styles.destinations}>
      {destinationIdeas.map(({ city, photo, caption, text }) => {
        const selected = value === text;
        const Icon = selected ? Check : ArrowUpLeft;
        return (
          <button
            type="button"
            key={city}
            aria-label={`${city} · ${caption} 입력`}
            aria-describedby={`idea-${city}`}
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onPick(text)}
            className={styles.destination}
          >
            <span className={styles.photo}>
              <Image src={thumbnail(photo)} alt="" fill unoptimized loading="eager" />
              <span id={`idea-${city}`}>{text}</span>
            </span>
            <span className={styles.caption}>
              <strong>{city}</strong>
              <span>{caption}</span>
            </span>
            <Icon size={17} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
