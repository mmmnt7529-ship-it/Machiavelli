"""All EGX stocks with Arabic/English names and common spellings, plus a fuzzy resolver
so 'جلاسكو' finds Glaxo, 'طلعت' finds TMGH, 'cib' finds COMI, etc."""
import re
from difflib import SequenceMatcher

# symbol: (Arabic name, English name, extra spellings / nicknames)
STOCKS: dict[str, tuple[str, str, list[str]]] = {
    # ---- banks ----
    "COMI": ("البنك التجاري الدولي", "Commercial International Bank", ["التجاري الدولي", "التجاري", "سي اي بي", "cib", "البنك التجاري"]),
    "CIEB": ("كريدي أجريكول مصر", "Credit Agricole Egypt", ["كريدي اجريكول", "كريدي", "الكريدي", "credit agricole"]),
    "ADIB": ("مصرف أبوظبي الإسلامي", "Abu Dhabi Islamic Bank Egypt", ["ابوظبي الاسلامي", "ابو ظبي", "مصرف ابوظبي", "adib"]),
    "SAUD": ("بنك البركة مصر", "Al Baraka Bank Egypt", ["البركة", "بنك البركة", "albaraka"]),
    "QNBE": ("بنك قطر الوطني", "QNB Egypt", ["قطر الوطني", "قطر الوطني الاهلي", "كيو ان بي", "qnb", "qnba"]),
    "HDBK": ("بنك التعمير والإسكان", "Housing & Development Bank", ["التعمير والاسكان", "بنك التعمير", "التعمير"]),
    "FAIT": ("بنك فيصل الإسلامي", "Faisal Islamic Bank", ["فيصل", "بنك فيصل", "فيصل الاسلامي"]),
    "EXPA": ("البنك المصري لتنمية الصادرات", "Export Development Bank of Egypt", ["تنمية الصادرات", "بنك الصادرات"]),
    "SAIB": ("بنك الشركة المصرفية العربية الدولية", "SAIB Bank", ["المصرفية العربية", "ساib", "saib"]),
    "CANA": ("بنك قناة السويس", "Suez Canal Bank", ["قناة السويس", "بنك القناة"]),
    "UBEE": ("المصرف المتحد", "The United Bank", ["المصرف المتحد", "المتحد"]),
    "EGBE": ("البنك المصري الخليجي", "Egyptian Gulf Bank", ["المصري الخليجي", "الخليجي"]),
    # ---- financial services ----
    "HRHO": ("إي إف جي القابضة", "EFG Holding", ["هيرميس", "هرميس", "اي اف جي", "efg", "hermes"]),
    "BTFH": ("بلتون القابضة", "Beltone Holding", ["بلتون", "beltone"]),
    "EFIH": ("إي فاينانس", "e-finance", ["اي فاينانس", "ايفاينانس", "efinance"]),
    "FWRY": ("فوري", "Fawry", ["فورى", "fawry"]),
    "CCAP": ("القلعة القابضة", "Qalaa Holdings", ["القلعه", "قلعة", "qalaa"]),
    "CICH": ("سي آي كابيتال", "CI Capital", ["سي اي كابيتال", "ci capital"]),
    "OFH": ("أوراسكوم المالية القابضة", "Orascom Financial Holding", ["اوراسكوم المالية"]),
    "EKHO": ("القابضة المصرية الكويتية", "Egypt Kuwait Holding", ["المصرية الكويتية", "الكويتية", "ekh"]),
    "VALU": ("ڤاليو", "valU", ["فاليو", "valu"]),
    "CNFN": ("كونتكت المالية", "Contact Financial", ["كونتكت", "contact"]),
    "PRMH": ("برايم القابضة", "Prime Holding", ["برايم", "prime"]),
    "AIH": ("أرابيا إنفستمنتس", "Arabia Investments Holding", ["ارابيا", "arabia"]),
    "ASPI": ("أسباير كابيتال", "Aspire Capital", ["اسباير", "aspire"]),
    "BINV": ("بي إنفستمنتس", "B Investments", ["بي انفستمنتس", "b investments"]),
    "RAYA": ("راية القابضة", "Raya Holding", ["راية", "رايه", "raya"]),
    "OIH": ("أوراسكوم للاستثمار القابضة", "Orascom Investment Holding", ["اوراسكوم للاستثمار"]),
    "ACAMD": ("العربية لإدارة وتطوير الأصول", "Arab Co. for Asset Management", ["ادارة الاصول", "العربية لادارة الاصول"]),
    "AFDI": ("الأهلي للتنمية والاستثمار", "Al Ahly for Development", ["الاهلي للتنمية"]),
    # ---- real estate ----
    "TMGH": ("طلعت مصطفى القابضة", "Talaat Moustafa Group", ["طلعت مصطفى", "طلعت", "مجموعة طلعت", "tmg", "talaat"]),
    "PHDC": ("بالم هيلز للتعمير", "Palm Hills Developments", ["بالم هيلز", "بالم", "palm hills"]),
    "EMFD": ("إعمار مصر", "Emaar Misr", ["اعمار", "اعمار مصر", "emaar"]),
    "OCDI": ("سوديك", "SODIC", ["سوديك", "sodic", "السادس من اكتوبر للتنمية"]),
    "MASR": ("مدينة مصر للإسكان", "Madinet Masr", ["مدينة مصر", "مدينه نصر", "مدينة نصر", "madinet"]),
    "HELI": ("مصر الجديدة للإسكان", "Heliopolis Housing", ["مصر الجديدة", "هليوبوليس", "heliopolis"]),
    "ORHD": ("أوراسكوم للتنمية مصر", "Orascom Development Egypt", ["اوراسكوم للتنمية", "الجونة"]),
    "ZMID": ("زهراء المعادي", "Zahraa El Maadi", ["زهراء", "زهراء المعادي"]),
    "PRDC": ("بايونيرز بروبرتيز", "Pioneers Properties", ["بايونيرز", "pioneers"]),
    "UNIT": ("المتحدة للإسكان والتعمير", "United Housing & Development", ["المتحدة للاسكان"]),
    "ELKA": ("القاهرة للإسكان والتعمير", "Cairo Housing", ["القاهرة للاسكان"]),
    "ELSH": ("الشمس للإسكان", "Al Shams Housing", ["الشمس"]),
    "EHDR": ("المصريين للإسكان", "Egyptians Housing", ["المصريين للاسكان"]),
    "AMER": ("عامر جروب", "Amer Group", ["عامر", "عامر جروب", "amer"]),
    "RREI": ("العربية للاستثمار العقاري", "Arab Real Estate Investment", ["العربية للاستثمار العقاري"]),
    "ARAB": ("المطورون العرب القابضة", "Arab Developers Holding", ["المطورون العرب", "المطورين العرب"]),
    "PORT": ("بورتو جروب", "Porto Group", ["بورتو", "porto"]),
    "UTOP": ("يوتوبيا", "Utopia", ["يوتوبيا"]),
    "CAED": ("القاهرة للخدمات التعليمية", "Cairo Educational Services", ["القاهرة للخدمات التعليمية", "الخدمات التعليمية"]),
    "EIUD": ("المصريين للاستثمار والتنمية العمرانية", "Egyptians for Investment & Urban Development", ["المصريين للاستثمار"]),
    "MPRC": ("مدينة الإنتاج الإعلامي", "Egyptian Media Production City", ["الانتاج الاعلامي", "مدينة الانتاج"]),
    "EGTS": ("المصرية للمنتجعات السياحية", "Egyptian Resorts", ["المنتجعات السياحية", "المنتجعات"]),
    "MHOT": ("مصر للفنادق", "Misr Hotels", ["مصر للفنادق"]),
    "SDTI": ("شارم دريمز", "Sharm Dreams", ["شارم دريمز", "شرم دريمز"]),
    "ACGC": ("العربية لحليج الأقطان", "Arabia Cotton Ginning", ["حليج الاقطان", "حليج"]),
    # ---- industry & materials ----
    "SWDY": ("السويدي إليكتريك", "Elsewedy Electric", ["السويدي", "سويدي", "elsewedy"]),
    "ORAS": ("أوراسكوم كونستراكشون", "Orascom Construction", ["اوراسكوم كونستراكشون", "اوراسكوم للانشاءات", "orascom"]),
    "EAST": ("الشرقية للدخان", "Eastern Company", ["الشرقية", "الدخان", "ايسترن", "eastern"]),
    "ABUK": ("أبوقير للأسمدة", "Abu Qir Fertilizers", ["ابوقير", "ابو قير", "abu qir"]),
    "MFPC": ("مصر لإنتاج الأسمدة - موبكو", "MOPCO", ["موبكو", "mopco"]),
    "EGAL": ("مصر للألومنيوم", "Egypt Aluminum", ["مصر للالومنيوم", "الالومنيوم", "egyptalum"]),
    "AMOC": ("الإسكندرية للزيوت المعدنية", "Alexandria Mineral Oils", ["اموك", "الزيوت المعدنية", "amoc"]),
    "SKPC": ("سيدي كرير للبتروكيماويات", "Sidi Kerir Petrochemicals", ["سيدي كرير", "سيدى كرير", "sidpec"]),
    "EGCH": ("كيما", "Egyptian Chemical Industries (Kima)", ["كيما", "kima"]),
    "ESRS": ("حديد عز", "Ezz Steel", ["حديد عز", "ezz"]),
    "IRAX": ("عز الدخيلة للصلب - الإسكندرية", "Ezz Aldekhela Steel", ["عز الدخيلة", "الدخيلة"]),
    "IRON": ("الحديد والصلب المصرية", "Egyptian Iron & Steel", ["الحديد والصلب"]),
    "ATQA": ("مصر الوطنية للصلب - عتاقة", "Misr National Steel (Ataqa)", ["عتاقة"]),
    "ISMQ": ("الحديد والصلب للمناجم والمحاجر", "Iron & Steel for Mines & Quarries", ["المناجم والمحاجر"]),
    "SCEM": ("سيناء للأسمنت", "Sinai Cement", ["سيناء للاسمنت", "اسمنت سيناء"]),
    "ARCC": ("العربية للأسمنت", "Arabian Cement", ["العربية للاسمنت"]),
    "MCQE": ("مصر للأسمنت - قنا", "Misr Cement Qena", ["اسمنت قنا", "مصر للاسمنت"]),
    "SUCE": ("السويس للأسمنت", "Suez Cement", ["السويس للاسمنت", "اسمنت السويس"]),
    "SVCE": ("جنوب الوادي للأسمنت", "South Valley Cement", ["جنوب الوادي"]),
    "MBSC": ("مصر بني سويف للأسمنت", "Misr Beni Suef Cement", ["بني سويف للاسمنت"]),
    "ELEC": ("الكابلات الكهربائية المصرية", "Electro Cable Egypt", ["الكابلات", "الكابلات الكهربائية"]),
    "ENGC": ("الصناعات الهندسية المعمارية - إيكون", "ICON", ["الصناعات الهندسية", "ايكون"]),
    "IEEC": ("المشروعات الصناعية والهندسية", "Industrial Engineering Projects", ["المشروعات الصناعية"]),
    "MTIE": ("إم إم جروب", "MM Group", ["ام ام جروب", "mm group"]),
    "KZPC": ("كفر الزيات للمبيدات", "Kafr El Zayat Pesticides", ["كفر الزيات"]),
    "EFIC": ("المالية والصناعية المصرية", "Egyptian Financial & Industrial", ["المالية والصناعية"]),
    "SMFR": ("سماد مصر - إيجيفرت", "Samad Misr", ["سماد مصر"]),
    "MICH": ("مصر لصناعة الكيماويات", "Misr Chemical Industries", ["مصر للكيماويات"]),
    "ECAP": ("العز للسيراميك والبورسلين - الجوهرة", "Al Ezz Ceramics (Gemma)", ["الجوهرة", "العز للسيراميك"]),
    "CERA": ("العربية للخزف - سيراميكا ريماس", "Arab Ceramics", ["العربية للخزف", "ريماس"]),
    "PRCL": ("العامة لمنتجات الخزف والصيني - شيني", "Chinni", ["شيني", "الخزف والصيني"]),
    "LCSW": ("ليسيكو مصر", "Lecico Egypt", ["ليسيكو", "lecico"]),
    "ASCM": ("أسيك للتعدين - أسكوم", "ASCOM", ["اسكوم", "ascom"]),
    "NCCW": ("النصر للأعمال المدنية", "Nasr Civil Works", ["النصر للاعمال المدنية"]),
    "UEGC": ("الصعيد العامة للمقاولات", "Upper Egypt Contracting", ["الصعيد للمقاولات"]),
    "GGCC": ("الجيزة العامة للمقاولات", "Giza General Contracting", ["الجيزة للمقاولات"]),
    "UNIP": ("يونيفرسال للورق ومواد التعبئة", "Universal Paper", ["يونيفرسال"]),
    "RAKT": ("راكتا للورق", "Rakta Paper", ["راكتا"]),
    "MOIL": ("ماريديف للخدمات البترولية", "Maridive & Oil Services", ["ماريديف"]),
    "TAQA": ("طاقة عربية", "TAQA Arabia", ["طاقة عربية", "طاقه"]),
    "EGAS": ("غاز مصر", "Gas Misr", ["غاز مصر"]),
    "AIDC": ("العربية للاستثمارات والتنمية", "Arab Investments & Development", ["العربية للاستثمارات"]),
    "KRDI": ("الخير للتنمية والاستثمار", "Al Khair River", ["الخير للتنمية"]),
    # ---- textiles ----
    "ORWE": ("النساجون الشرقيون", "Oriental Weavers", ["النساجون", "النساجين", "oriental weavers"]),
    "DSCW": ("دايس للملابس الجاهزة", "Dice Sport & Casual Wear", ["دايس", "dice"]),
    "KABO": ("النصر للملابس والمنسوجات - كابو", "KABO", ["كابو", "kabo"]),
    "SPIN": ("الإسكندرية للغزل والنسيج", "Alexandria Spinning & Weaving", ["الغزل والنسيج", "سبينالكس"]),
    # ---- food & consumer ----
    "JUFO": ("جهينة للصناعات الغذائية", "Juhayna Food", ["جهينة", "جهينه", "juhayna"]),
    "EFID": ("إيديتا للصناعات الغذائية", "Edita Food", ["ايديتا", "اديتا", "edita"]),
    "OLFI": ("عبور لاند", "Obour Land", ["عبور لاند", "عبورلاند", "obour", "العبور"]),
    "POUL": ("القاهرة للدواجن", "Cairo Poultry", ["القاهرة للدواجن"]),
    "SUGR": ("الدلتا للسكر", "Delta Sugar", ["الدلتا للسكر", "دلتا للسكر", "السكر"]),
    "EPCO": ("مصر للدواجن", "Egypt for Poultry", ["مصر للدواجن"]),
    "ADPC": ("العربية لمنتجات الألبان - آراب ديري", "Arab Dairy", ["اراب ديري", "منتجات الالبان"]),
    "IFAP": ("الدولية للمحاصيل الزراعية", "International Agricultural Products", ["الدولية للمحاصيل", "المحاصيل الزراعية"]),
    "INFI": ("الإسماعيلية الوطنية للصناعات الغذائية - فوديكو", "Ismailia National Food", ["فوديكو", "الاسماعيلية الوطنية"]),
    "AJWA": ("أجواء للصناعات الغذائية", "Ajwa", ["اجواء"]),
    "MPCO": ("المنصورة للدواجن", "Mansourah Poultry", ["المنصورة للدواجن"]),
    "ISMA": ("الإسماعيلية مصر للدواجن", "Ismailia Misr Poultry", ["الاسماعيلية للدواجن"]),
    "DOMT": ("دومتي - العربية للصناعات الغذائية", "Domty", ["دومتي", "دومتى", "domty"]),
    "ZEOT": ("الزيوت المستخلصة ومنتجاتها", "Extracted Oils", ["الزيوت المستخلصة", "زيوت مستخلصة", "المستخلصة", "zeot"]),
    "MOSC": ("مصر للزيوت والصابون", "Misr Oils & Soap", ["الزيوت والصابون"]),
    "ELNA": ("النصر لتصنيع الحاصلات الزراعية", "El Nasr Agricultural Crops", ["الحاصلات الزراعية"]),
    # ---- health ----
    "CLHO": ("مستشفى كليوباترا", "Cleopatra Hospital", ["كليوباترا", "كليوباطرا", "cleopatra"]),
    "ISPH": ("ابن سينا فارما", "Ibnsina Pharma", ["ابن سينا", "ibnsina"]),
    "PHAR": ("المصرية الدولية للصناعات الدوائية - إيبيكو", "EIPICO", ["ايبيكو", "ابيكو", "eipico"]),
    "NIPH": ("النيل للأدوية", "El Nile Pharmaceuticals", ["النيل للادوية"]),
    "BIOC": ("جلاكسو سميثكلاين", "GlaxoSmithKline Egypt", ["جلاكسو", "جلاسكو", "جلاكسوسميثكلاين", "سميث كلاين", "glaxo", "gsk"]),
    "MIPH": ("مينا فارم", "Minapharm", ["مينافارم", "مينا فارم", "minapharm"]),
    "OCPH": ("أكتوبر فارما", "October Pharma", ["اكتوبر فارما"]),
    "RMDA": ("راميدا للأدوية", "Rameda", ["راميدا", "rameda"]),
    "ADCI": ("العربية للأدوية", "Arab Drug Company", ["العربية للادوية"]),
    "AXPH": ("الإسكندرية للأدوية", "Alexandria Pharmaceuticals", ["الاسكندرية للادوية"]),
    "MCRO": ("ماكرو جروب للأدوية", "Macro Group Pharma", ["ماكرو", "macro"]),
    "AMES": ("الإسكندرية للخدمات الطبية - المركز الطبي الجديد", "Alexandria New Medical Center", ["المركز الطبي الجديد"]),
    "SPMD": ("سبيد ميديكال", "Speed Medical", ["سبيد ميديكال", "سبيد"]),
    # ---- telecom, media, services ----
    "ETEL": ("المصرية للاتصالات", "Telecom Egypt", ["المصرية للاتصالات", "تليكوم ايجيبت", "telecom egypt"]),
    "EGSA": ("نايل سات", "Nilesat", ["نايل سات", "نايلسات"]),
    "RACC": ("راية لخدمات مراكز الاتصالات", "Raya Customer Experience", ["راية لمراكز الاتصالات"]),
    "GBCO": ("جي بي كوربوريشن", "GB Corp", ["جي بي اوتو", "غبور", "جي بي", "gb auto"]),
    "ALCN": ("الإسكندرية لتداول الحاويات", "Alexandria Container", ["الحاويات", "تداول الحاويات"]),
    "CSAG": ("القناة للتوكيلات الملاحية", "Canal Shipping Agencies", ["التوكيلات الملاحية"]),
    "ETRS": ("المصرية لخدمات النقل - إيجيترانس", "Egytrans", ["ايجيترانس", "خدمات النقل"]),
    "CIRA": ("القاهرة للاستثمار والتنمية العقارية - سيرا للتعليم", "CIRA Education", ["سيرا", "cira", "القاهرة للاستثمار العقاري", "القاهرة للاستثمار"]),
    "ODIN": ("أودن للاستثمارات", "ODIN Investments", ["اودن"]),
    "DEIN": ("الدلتا للتأمين", "Delta Insurance", ["الدلتا للتامين"]),
}

# The 50 main names + speculation universe used by the daily report keep their short names
NAMES: dict[str, str] = {s: v[0] for s, v in STOCKS.items()}

_DIAC = re.compile(r"[ً-ْـ]")
STOP = {"سعر", "سهم", "اسهم", "تحليل", "حلل", "نبهني", "نبّهني", "ذكرني", "اشتريت", "شريت", "بعت", "بيعت",
        "قارن", "تابع", "لو", "وصل", "يوصل", "ب", "بسعر", "و", "عامل", "ايه", "اي", "كام", "شركه", "شركة",
        "بكام", "النهارده", "دلوقتي", "عن", "في", "على", "علي", "من", "يا", "بوت", "ممكن", "عاوز", "عايز",
        "رايك", "رأيك", "the", "stock", "price", "of"}


def norm(t: str) -> str:
    """Normalize Arabic spelling variants and case."""
    t = _DIAC.sub("", t.lower())
    t = re.sub("[إأآٱ]", "ا", t)
    t = t.replace("ة", "ه").replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي").replace("ڤ", "ف")
    t = re.sub(r"[^\w\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def _strip_al(w: str) -> str:
    return w[2:] if w.startswith("ال") and len(w) > 4 else w


# alias (normalized) -> symbol
ALIASES: dict[str, str] = {}
for _sym, (_ar, _en, _extra) in STOCKS.items():
    for _a in [_ar, _en, *_extra]:
        _n = norm(_a)
        if len(_n) >= 3 or _n.isascii():
            ALIASES.setdefault(_n, _sym)


from .phonetic import AR_EXTRA as _AR_EXTRA  # Arabic names of stocks outside the list above
for _sym, _names in _AR_EXTRA.items():
    for _a in _names:
        ALIASES.setdefault(norm(_a), _sym)


def _words(text: str) -> list[str]:
    return [w for w in norm(text).split() if w not in STOP and not w.replace(".", "").isdigit()]


# listed tickers that are also everyday English/franco words: typed in small letters they are not a stock
TICKER_WORDS = {"FIRE", "TOUR", "MISR", "ALEX", "SINA", "MENA", "BONY", "POCO", "TORA", "GROV", "VERT", "ROTO", "MILS",
                "NAMI", "KORA", "TALM", "LUTS", "SPRK", "RUBX", "COPR", "GEOS", "ELAB", "MAAL", "WKOL"}


def _osa1(a: str, b: str) -> bool:
    """a and b differ by exactly one edit (substitution, insertion, deletion or swap of neighbours)."""
    if a == b or abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        d = [i for i in range(len(a)) if a[i] != b[i]]
        return len(d) == 1 or (len(d) == 2 and d[1] == d[0] + 1 and a[d[0]] == b[d[1]] and a[d[1]] == b[d[0]])
    s, l = (a, b) if len(a) < len(b) else (b, a)
    return any(l[:i] + l[i + 1:] == s for i in range(len(l)))


def _one_off(w: str) -> str | None:
    """The single listed ticker one typo away from `w` (ties → the bot's own list, same first two letters), else None."""
    if w in _egx_all() or w in STOCKS:
        return None
    near = [k for k in set(_egx_all()) | set(STOCKS) if k.isalpha() and len(k) >= 4 and _osa1(w, k)]
    if len(near) > 1:
        near = [k for k in near if k in STOCKS and k[:2] == w[:2]] or [k for k in near if k[:2] == w[:2]]
    return near[0] if len(near) == 1 else None


def _egx_all() -> dict:
    from .phonetic import EGX_ALL
    return EGX_ALL


def resolve(text: str) -> tuple[str | None, bool]:
    """Find the stock meant in `text`. Returns (symbol, exact). exact=False means a fuzzy guess."""
    # 1) a ticker typed directly
    from .phonetic import TICKER_ALIAS
    for w in re.findall(r"[A-Za-z]{3,5}", text):
        if w.upper() in STOCKS:
            return w.upper(), True
        if w.upper() in TICKER_ALIAS:
            return TICKER_ALIAS[w.upper()], True
        if w.upper() in _egx_all() and (w.isupper() or w.upper() not in TICKER_WORDS):   # any listed ticker («ICID»), not only the 141
            return w.upper(), True
    words = _words(text)
    if not words:
        return None, False
    joined = " ".join(words)
    # 2) a known name/alias inside the text (longest wins)
    best = None
    for alias, sym in ALIASES.items():
        if (f" {alias} " in f" {joined} ") and (best is None or len(alias) > len(best[0])):
            best = (alias, sym)
    if best:
        return best[1], True
    # 3) fuzzy: compare 1–3 word chunks with every alias (handles typos like جلاسكو / طلعت مصطفي)
    chunks = {" ".join(words[i:i + n]) for n in (1, 2, 3) for i in range(len(words) - n + 1)}
    chunks |= {_strip_al(c) for c in chunks}
    score, sym = 0.0, None
    for c in chunks:
        if len(c) < 3:
            continue
        for alias, s in ALIASES.items():
            if abs(len(alias) - len(c)) > 4:
                continue
            r = SequenceMatcher(None, c, alias).ratio()
            if r > score:
                score, sym = r, s
    if score >= 0.78:
        return sym, False
    # 4) any EGX stock by how it sounds («فيوتشر كير» → Future Care), incl. stocks outside the bot's list
    from .phonetic import find as _ph_find
    ph, _ = _ph_find(text, STOP)
    if ph:
        return ph, False
    # 5) an unknown ticker typed in Latin letters: one letter off a listed ticker («MTEE» → MTIE) → that one, as a
    #    guess; otherwise let the data source try it
    for w in re.findall(r"\b[A-Za-z]{4,5}\b", text):
        near = _one_off(w.upper())
        return (near or w.upper()), False
    return None, False


def px(v: float) -> str:
    """Price as the exchange shows it: 3 decimals under 1 EGP (0.315), else 2 (6.87, 1,234.50)."""
    return f"{v:,.3f}" if abs(v) < 1 else f"{v:,.2f}"


def display(sym: str) -> str:
    return NAMES.get(sym, sym)


# Names that are also everyday words, places or people: in group chat they only count
# as a stock when the message clearly talks about stocks (see engage.group_mention).
AMBIGUOUS = {norm(a) for a in [
    "amer", "arabia", "contact", "dice", "icon", "macro", "porto", "prime", "raya", "eastern", "utopia",
    "البركة", "التجاري", "التعمير", "الجونة", "الجوهرة", "الحاويات", "الخليجي", "الدخان", "السكر", "الشرقية",
    "الشمس", "القلعة", "الكابلات", "الكويتية", "المتحد", "المنتجعات", "الالومنيوم", "حليج", "سبيد", "طاقة",
    "عامر", "فيصل", "قلعة", "ماكرو", "بالم", "زهراء", "راية", "طلعت", "كريدي", "هليوبوليس", "heliopolis",
    "مصر الجديدة", "مدينة نصر", "مدينه نصر", "مدينة مصر", "قناة السويس", "بنك القناة", "ايكون", "دايس",
    "سيرا", "غبور", "كابو", "العبور", "talaat", "طاقه", "سويدي", "اجواء", "برايم", "بورتو", "يوتوبيا",
    "ايسترن", "كونتكت", "ارابيا", "عامر جروب", "الكريدي", "المصرية الكويتية", "التعمير والاسكان",
    "القاهرة للاسكان", "المتحدة للاسكان", "الشمس للاسكان", "ماريديف", "سبينالكس",
]}


def find_mention(text: str) -> tuple[str, str] | None:
    """(symbol, matched alias) for a stock named exactly in `text` (no fuzzy guesses).
    A Latin ticker only counts when typed in capitals (COMI), so English words don't match."""
    for w in re.findall(r"\b[A-Z]{3,5}\b", text):
        if w in STOCKS:
            return w, w
        if w in _egx_all():          # a listed ticker outside the 141 («ICID»): needs stock talk (see group_mention)
            return w, "~" + w
    joined = " ".join(_words(text))
    best = None
    for alias, sym in ALIASES.items():
        if f" {alias} " in f" {joined} " and (best is None or len(alias) > len(best[1])):
            best = (sym, alias)
    return best


def suggest(text: str, limit: int = 6) -> list[str]:
    """Several candidates when a word fits more than one company (e.g. 'اوراسكوم')."""
    words = [w for w in _words(text) if len(w) >= 4]
    out: list[str] = []
    for w in words:
        for alias, sym in ALIASES.items():
            if (w in alias.split() or _strip_al(w) in alias.split()) and sym not in out:
                out.append(sym)
    if not out:
        from .phonetic import find as _ph_find
        out = _ph_find(text, STOP)[1]
    return out[:limit]


EXTRA_AR = {"ICID": "العالمية للاستثمار والتنمية", "FERC": "فيركيم مصر للأسمدة", "AJWA": "أجواء للصناعات الغذائية"}


def display(sym: str) -> str:  # noqa: F811  (falls back to the report's short names)
    from .market import ALL_NAMES
    from .phonetic import EGX_ALL
    return NAMES.get(sym) or ALL_NAMES.get(sym) or EXTRA_AR.get(sym) or EGX_ALL.get(sym) or sym
