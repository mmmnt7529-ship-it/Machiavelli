import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { QUESTION_LINK } from '../config/business';
import { IconDown } from './Icons';
import { WhatsAppMark } from './BrandIcons';

export function Hero() {
  return (
    <section className="scene hero theme-paper" data-scene="hero" id="top" aria-labelledby="hero-title">
      <div className="grid hero__grid">
        <h1 id="hero-title" className="hero__title display">
          <span className="reveal-line">مش ناقصك سهم جديد.</span>
          <span className="reveal-line hero__title-2">
            ناقصك قرار <span className="calm-word">أهدى<svg viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8 C 30 3, 60 10, 118 5" /></svg></span>.
          </span>
        </h1>

        <div className="hero__side shama-row">
          <ShamaLine seat="hero" />
          <Seat id="hero" />
        </div>

        <p className="hero__lede lede">
          غرفة ميكافيلي الخاصة بتنظم لك متابعة السوق قبل الجلسة وأثناءها وبعدها—من غير وعود، ومن غير تهويل.
        </p>

        <div className="hero__ctas">
          <a href="#assess" className="btn btn--ink">
            شوف جوه الغرفة
            <IconDown />
          </a>
          <a href={QUESTION_LINK} className="btn btn--quiet" target="_blank" rel="noopener noreferrer">
            <WhatsAppMark />
            اسأل قبل ما تدفع
          </a>
        </div>

        <div className="hero__trust">
          <p className="market-badge">
            <span className="market-badge__dot" aria-hidden="true" />
            <bdi lang="en" className="num">EGX</bdi> • متابعة البورصة المصرية
          </p>
          <p className="fine">متابعة وتحليل تعليمي للبورصة المصرية. التنفيذ وإدارة رأس المال مسؤوليتك.</p>
          <p className="fine">منصة تحليلية مستقلة وغير تابعة للبورصة المصرية أو لأي شركة وساطة.</p>
        </div>
      </div>
    </section>
  );
}
