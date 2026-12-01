import { useCallback } from 'react';
import { registerSeat } from '../character/director';
import type { SeatId } from '../content/lines';

/** A reserved, empty place in the layout where Sham'a sits. Nothing else may go here. */
export function Seat({ id, className = '' }: { id: SeatId; className?: string }) {
  const ref = useCallback((el: HTMLDivElement | null) => registerSeat(id, el), [id]);
  return <div ref={ref} className={`seat seat--${id} ${className}`} data-seat={id} aria-hidden="true" />;
}
