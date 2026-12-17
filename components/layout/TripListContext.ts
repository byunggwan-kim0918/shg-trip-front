import { createContext, type RefObject } from 'react';

type TripListControl = {
  trigger: RefObject<HTMLButtonElement | null>;
  open: boolean;
  show: (onDetails?: () => void) => void;
};

export const TripListContext = createContext<TripListControl | null>(null);
