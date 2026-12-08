// Fictional social-media personas, channels and news outlets. All names are invented.
// credibility = historical true-hit rate the game tracks and can reveal to the player.

export const PERSONAS = {
  captain: {
    id: 'captain', platform: 'telegram', name: 'الكابتن سمير VIP 💰🚀', handle: '@captain_samir_vip',
    followers: 186000, credibility: 0.22, avatar: '🧢', role: 'pump_channel',
    bio_ar: 'قناة توصيات "مضمونة" — الاشتراك الـ VIP بـ ٥٠٠ جنيه في الشهر',
  },
  saqr: {
    id: 'saqr', platform: 'telegram', name: 'صقور البورصة 🦅', handle: '@soqour_elborsa',
    followers: 74000, credibility: 0.31, avatar: '🦅', role: 'amplifier',
    bio_ar: 'بنعيد نشر "الفرص" — من غير ما نسأل جت منين',
  },
  hazem: {
    id: 'hazem', platform: 'facebook', name: 'أسرار البورصة مع أ. حازم', handle: 'Hazem.Borsa.Secrets',
    followers: 412000, credibility: 0.28, avatar: '👔', role: 'facebook_guru',
    bio_ar: 'خبير أسواق مال "معتمد" — لايف كل يوم الساعة ١٠ بالليل',
  },
  nour: {
    id: 'nour', platform: 'facebook', name: 'نور | تحليل فني بهدوء', handle: 'Nour.Charts',
    followers: 38000, credibility: 0.61, avatar: '📐', role: 'honest_analyst',
    bio_ar: 'محللة فنية — بتكتب وقف الخسارة قبل الهدف',
  },
  shella: {
    id: 'shella', platform: 'whatsapp', name: 'جروب الشلة 💎 (خاص)', handle: 'الشلة 💎',
    followers: 41, credibility: 0.55, avatar: '💎', role: 'insider_group',
    bio_ar: 'جروب واتساب مقفول — ٤١ عضو',
  },
  uncle: {
    id: 'uncle', platform: 'whatsapp', name: 'عمو فتحي', handle: 'Uncle Fathi',
    followers: 1, credibility: 0.35, avatar: '👴', role: 'family_tipster',
    bio_ar: 'مستثمر من أيام ٢٠٠٨ — "أنا ياما شفت"',
  },
  dealer: {
    id: 'dealer', platform: 'whatsapp', name: 'مدحت — الديلر', handle: 'Medhat Dealer',
    followers: 1, credibility: 0.5, avatar: '📞', role: 'broker_dealer',
    bio_ar: 'الديلر بتاعك في شركة السمسرة',
  },
  bullnile: {
    id: 'bullnile', platform: 'chirp', name: 'Bull Nile 🐂', handle: '@BullNileEGX',
    followers: 52000, credibility: 0.4, avatar: '🐂', role: 'fintwit',
    bio_ar: 'فين-تويتر مصري — نص كلامه إنجليزي',
  },
  bearish: {
    id: 'bearish', platform: 'chirp', name: 'الدب الحكيم 🐻', handle: '@WiseBearEG',
    followers: 23000, credibility: 0.5, avatar: '🐻', role: 'contrarian',
    bio_ar: 'دايمًا متشائم — ساعات بيصيب',
  },
};

export const NEWS_OUTLETS = {
  nile_eco: { id: 'nile_eco', name_ar: 'النيل الاقتصادية', name_en: 'Nile Economic', reliability: 0.9 },
  masr_money: { id: 'masr_money', name_ar: 'مصر ماني ديلي', name_en: 'Masr Money Daily', reliability: 0.75 },
  exchange: { id: 'exchange', name_ar: 'إفصاحات بورصة النيل', name_en: 'NX Disclosures', reliability: 1.0 },
  regulator: { id: 'regulator', name_ar: 'الهيئة الرقابية للأسواق', name_en: 'Markets Regulator', reliability: 1.0 },
};

// Fictional external entities used in stories
export const ENTITIES = {
  gulf_fund: { name_ar: 'مجموعة الريّان الخليجية القابضة', name_en: 'Al-Rayyan Gulf Holding' },
  china_textile: { name_ar: 'شركة "هوا شينغ" الصينية للنسيج', name_en: 'Hua Xing Textiles (China)' },
  state_bank: { name_ar: 'البنك الوطني الأول', name_en: 'First National Bank' },
};
