import { Fragment } from 'react';
import { LINES, SEAT_LINES, type LineId, type SeatId } from '../content/lines';
import { useApp } from '../lib/store';

/** Render a token, isolating any Latin digits so prices never flip in RTL. */
export function Token({ text }: { text: string }) {
  const m = text.match(/^([^0-9]*)([0-9][0-9.,]*[0-9]|[0-9])([^0-9]*)$/);
  if (!m) return <>{text}</>;
  return (
    <>
      {m[1]}
      <bdi className="num">{m[2]}</bdi>
      {m[3]}
    </>
  );
}

interface Props {
  seat: SeatId | 'checkout';
  className?: string;
  /** announce changes (reactions) to assistive tech */
  live?: boolean;
}

/** Sham'a's speech — doubles as the subtitle for her voice. */
export function ShamaLine({ seat, className = '', live = false }: Props) {
  const lineId: LineId = useApp((s) => s.seatLine[seat]) ?? (seat === 'checkout' ? 'checkout' : SEAT_LINES[seat]);
  const speech = useApp((s) => s.speech);
  const active = speech.seat === seat && speech.lineId === lineId && speech.speaking;
  const missing = speech.seat === seat && speech.lineId === lineId ? speech.missingAudio : null;
  const words = LINES[lineId].text.split(/\s+/);

  return (
    <figure className={`shama-line ${active ? 'is-speaking' : ''} ${className}`}>
      <figcaption className="shama-line__who">
        <span className="shama-line__dot" aria-hidden="true" />
        شمعة
      </figcaption>
      <blockquote className="shama-line__text" aria-live={live ? 'polite' : undefined} key={lineId}>
        {words.map((w, i) => (
          <Fragment key={i}>
            <span className={`w ${active && i > speech.word ? 'is-ahead' : ''}`}>
              <Token text={w} />
            </span>{' '}
          </Fragment>
        ))}
      </blockquote>
      {missing && (
        <p className="dev-placeholder" role="note">
          <span className="num">DEV</span> ملف الصوت <bdi className="num">{missing}</bdi> لسه مش متسجل — الترجمة والحركة شغالين.
        </p>
      )}
    </figure>
  );
}
