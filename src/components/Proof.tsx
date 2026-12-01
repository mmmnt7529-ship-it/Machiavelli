import { presentableProof } from '../config/proof';

const KIND: Record<string, string> = {
  review: 'رأي مشترك',
  screenshot: 'لقطة موثقة',
  analysis: 'تحليل بتاريخه',
  beforeAfter: 'قبل وبعد — بالشرح الكامل',
  messageFormat: 'شكل رسالة حقيقية',
};

/** Renders nothing unless real, verified evidence has been supplied. */
export function Proof() {
  const items = presentableProof();
  if (items.length === 0) return null;
  return (
    <section className="scene proof theme-paper" aria-labelledby="proof-title">
      <div className="grid">
        <h2 id="proof-title" className="section-title display proof__title">الدليل يتعرض كامل… أو ميتعرضش.</h2>
        <ul className="proof__list">
          {items.map((p) => (
            <li key={p.date + p.title} className="proof__item">
              <p className="kicker">
                {KIND[p.kind]} — <time dateTime={p.date} className="num">{p.date}</time>
              </p>
              <h3>{p.title}</h3>
              {p.image && <img src={p.image.src} alt={p.image.alt} width={p.image.width} height={p.image.height} loading="lazy" />}
              <p>{p.context}</p>
              {p.attribution && <p className="fine">{p.attribution}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
