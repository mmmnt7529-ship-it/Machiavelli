import { BrandMark } from './Brand';

export function Footer() {
  return (
    <footer className="site-footer theme-ink">
      <div className="grid footer__grid">
        <p className="footer__brand">
          <BrandMark size={28} />
          غرفة ميكافيلي الخاصة
        </p>
        <p className="footer__legal">
          المحتوى المقدم متابعة وتحليل تعليمي للبورصة المصرية، ولا يمثل توصية بالشراء أو البيع. التداول فيه مكسب وخسارة، والتحليل ممكن ينجح أو يفشل. قرار التنفيذ وإدارة رأس المال مسؤولية صاحب المحفظة بالكامل.
        </p>
        <p className="footer__note fine">
          شمعة شخصية من غرفة ميكافيلي. مفيش بيانات بتتسجل من الصفحة دي — حتى إجابة السؤال.
        </p>
      </div>
    </footer>
  );
}
