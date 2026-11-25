import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMedia } from '@/shared/hooks/use-media.js';
import { ANYONE, matchTrade, TRADES, type Trade } from './trades.js';

export interface PeopleRowProps {
  work: string;
  frozen: boolean;
  onPick: (work: string) => void;
}

/** Everybody on one line. Where they do not all fit, the row moves so the red person is in view. */
export function PeopleRow({ work, frozen, onPick }: PeopleRowProps) {
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const [paused, setPaused] = useState(false);
  const [pointed, setPointed] = useState<Trade | null>(null);
  const [turn, setTurn] = useState(3);
  const [shift, setShift] = useState(0);

  const frame = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const red = useRef<HTMLDivElement>(null);

  const matched = matchTrade(work);
  const running = !still && !paused && !pointed && !matched && !frozen;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTurn((current) => current + 1), 2600);
    return () => clearInterval(timer);
  }, [running]);

  const last = TRADES.length - 1;
  const step = last < 1 ? 0 : turn % (last * 2);
  const index = step <= last ? step : last * 2 - step;
  const chosen = pointed ?? matched ?? TRADES[index] ?? ANYONE;

  useLayoutEffect(() => {
    function place() {
      if (!frame.current || !strip.current || !red.current) return;
      const room = frame.current.clientWidth;
      const middle = red.current.offsetLeft + red.current.offsetWidth / 2;
      setShift(Math.max(0, Math.min(middle - room / 2, strip.current.scrollWidth - room)));
    }
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [chosen]);

  return (
    <div className="row">
      <div className="row__frame" ref={frame} role="img" aria-label="A row of people who do all kinds of work. One of them is red.">
        <div className="row__strip" ref={strip} style={{ transform: `translateX(${-shift}px)` }} onPointerLeave={() => setPointed(null)}>
          {TRADES.map((person) => (
            <div
              key={person.id}
              ref={person === chosen ? red : undefined}
              className={'row__person' + (person === chosen ? ' row__person--red' : '')}
              onPointerEnter={(event) => event.pointerType === 'mouse' && setPointed(person)}
              onClick={() => onPick(person === ANYONE ? '' : person.name)}
            >
              <span className="picture row__figure" aria-hidden="true" dangerouslySetInnerHTML={{ __html: person.artwork }} />
              <span className="row__name">{person.name}</span>
            </div>
          ))}
        </div>
      </div>
      {!still && (
        <button type="button" className="row__pace" onClick={() => setPaused((was) => !was)}>
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            {paused ? <path fill="currentColor" d="M3 1L14 8L3 15Z" /> : <path fill="currentColor" d="M2 1H6V15H2ZM10 1H14V15H10Z" />}
          </svg>
          {paused ? 'Play' : 'Pause'}
        </button>
      )}
    </div>
  );
}
