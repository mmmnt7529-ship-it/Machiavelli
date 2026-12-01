import { useEffect, useId, useState } from 'react';
import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { say } from '../speech/engine';
import { flyTo } from '../character/director';
import { getState } from '../lib/store';
import type { LineId } from '../content/lines';
import { IconArrow } from './Icons';

const OPTIONS: { text: string; line: LineId }[] = [
  { text: 'بدخل بعد ما الحركة تكون حصلت.', line: 'assess1' },
  { text: 'بتشتت بين كلام وجروبات كتير.', line: 'assess2' },
  { text: 'مش ببقى محدد مخاطرتي.', line: 'assess3' },
  { text: 'بتردد ومش بعرف ألتزم بخطتي.', line: 'assess4' },
];

/**
 * No-login, no-data micro-interaction. The answer lives only in component
 * state — it is never stored or transmitted.
 */
export function Assessment() {
  const [answer, setAnswer] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const name = useId();

  useEffect(() => {
    if (answer === null) return;
    const t = window.setTimeout(() => setRevealed(true), 1400);
    return () => window.clearTimeout(t);
  }, [answer]);

  const choose = async (i: number) => {
    setAnswer(i);
    if (getState().activeSeat !== 'assess') await flyTo('assess', { speak: false });
    void say(OPTIONS[i].line, 'assess');
  };

  return (
    <section className="scene assess theme-paper-deep" data-scene="assess" id="assess" aria-labelledby="assess-title">
      <div className="grid assess__grid">
        <p className="kicker">
          <bdi className="num">00</bdi> سؤال واحد، من غير تسجيل
        </p>
        <h2 id="assess-title" className="section-title display assess__title">
          إيه أكتر حاجة بتلخبطك في السوق؟
        </h2>

        <fieldset className="assess__options">
          <legend className="sr-only">اختار إجابة واحدة</legend>
          {OPTIONS.map((o, i) => (
            <label key={o.line} className={`option ${answer === i ? 'is-chosen' : ''}`}>
              <input
                type="radio"
                name={name}
                value={i}
                checked={answer === i}
                onChange={() => void choose(i)}
              />
              <span className="option__num num" aria-hidden="true">
                0{i + 1}
              </span>
              <span className="option__text">{o.text}</span>
              <span className="option__state" aria-hidden="true">
                {answer === i ? 'اخترت ده' : ''}
              </span>
            </label>
          ))}
        </fieldset>

        <div className="assess__side shama-row">
          <ShamaLine seat="assess" live />
          <Seat id="assess" />
        </div>

        <div className={`assess__reveal ${revealed ? 'is-shown' : ''}`} aria-hidden={!revealed}>
          <p className="assess__reveal-text">وده بالضبط اللي الغرفة معمولة عشانه.</p>
          <a href="#room" className="btn btn--ink" tabIndex={revealed ? 0 : -1}>
            وريني النظام
            <IconArrow />
          </a>
        </div>
      </div>
    </section>
  );
}
