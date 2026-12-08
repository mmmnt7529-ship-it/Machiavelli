// The cast and the places of the city. Every character is fictional; looks are drawn by pixel.js.

export const NPC = {
  uncle: { name_ar: 'عمو فتحي', name_en: 'Uncle Fathi', role_ar: 'زبون القهوة من ٣٠ سنة', role_en: 'Café regular for 30 years', av: { gender: 'm', skin: 2, hair: 'bald', hairColor: 3, outfit: 5, beard: 'mustache', accessory: 'beads', age: 'old', mood: 'smug' } },
  clerk: { name_ar: 'أ. منى — خدمة العملاء', name_en: 'Mona — client service', role_ar: 'شركة السمسرة', role_en: 'The brokerage', av: { gender: 'f', skin: 1, hijab: true, hijabColor: '#2c4a7a', outfit: 0, mood: 'happy', accessory: 'badge' } },
  dealer: { name_ar: 'مدحت الديلر', name_en: 'Medhat the dealer', role_ar: 'مندوب تداول — بيكلم ٢٠٠ عميل', role_en: 'Dealer with 200 clients', av: { gender: 'm', skin: 2, hair: 'side', hairColor: 0, outfit: 1, beard: 'stubble', accessory: 'phone', mood: 'smug', tieColor: '#6a2430' } },
  teller: { name_ar: 'أ. شريف — صراف البنك', name_en: 'Sherif — bank teller', role_ar: 'البنك', role_en: 'The bank', av: { gender: 'm', skin: 1, hair: 'short', hairColor: 1, outfit: 0, glasses: true, mood: 'neutral', tieColor: '#2c4a7a' } },
  analyst: { name_ar: 'د. سلمى — محللة مالية', name_en: 'Dr. Salma — analyst', role_ar: 'بيت الخبرة للأبحاث', role_en: 'Research house', av: { gender: 'f', skin: 0, hair: 'bob', hairColor: 1, outfit: 3, glasses: true, accessory: 'pen', mood: 'neutral' } },
  chief: { name_ar: 'المستشار عادل — رئيس الرقابة', name_en: 'Counselor Adel — head of surveillance', role_ar: 'إدارة الرقابة على التداول', role_en: 'Trading surveillance', av: { gender: 'm', skin: 2, hair: 'short', hairColor: 3, outfit: 1, glasses: true, beard: 'mustache', age: 'old', mood: 'neutral', tieColor: '#22553f' } },
  waiter: { name_ar: 'عم سيد القهوجي', name_en: 'Sayed the waiter', role_ar: 'القهوة', role_en: 'The café', av: { gender: 'm', skin: 3, hair: 'buzz', hairColor: 0, outfit: 5, beard: 'mustache', mood: 'happy' } },
  young: { name_ar: 'كريم — صاحبك', name_en: 'Karim — your friend', role_ar: 'طالب تجارة وعايش في الجروبات', role_en: 'Commerce student, lives in the groups', av: { gender: 'm', skin: 1, hair: 'curly', hairColor: 0, outfit: 3, tie: false, style: 'casual', mood: 'happy', accessory: 'phone' } },
  mom: { name_ar: 'ماما', name_en: 'Mom', role_ar: 'البيت', role_en: 'Home', av: { gender: 'f', skin: 2, hijab: true, hijabColor: '#5b3a6b', outfit: 4, mood: 'worried' } },
  dad: { name_ar: 'بابا', name_en: 'Dad', role_ar: 'موظف على المعاش وبيقرا الجرنال كل يوم', role_en: 'Retired, reads the paper daily', av: { gender: 'm', skin: 2, hair: 'side', hairColor: 3, outfit: 4, glasses: true, beard: 'mustache', age: 'old', tie: false, mood: 'neutral' } },
  sister: { name_ar: 'سارة — أختك', name_en: 'Sara — your sister', role_ar: 'ملكة الميمز', role_en: 'Queen of memes', av: { gender: 'f', skin: 1, hair: 'long', hairColor: 1, outfit: 2, style: 'casual', accessory: 'phone', mood: 'happy' } },
  captain: { name_ar: 'الكابتن سمير', name_en: 'Captain Samir', role_ar: 'صاحب جروب "صواريخ البورصة VIP"', role_en: 'Runs the "Bourse Rockets VIP" group', av: { gender: 'm', skin: 3, hair: 'short', hairColor: 0, outfit: 2, beard: 'beard', accessory: 'phone', style: 'casual', tie: false, mood: 'smug' } },
  guru: { name_ar: 'أ. حازم — أسرار البورصة', name_en: 'Hazem — Bourse Secrets', role_ar: 'نجم سوشيال بـ ٤٠٠ ألف متابع', role_en: 'Social star, 400k followers', av: { gender: 'm', skin: 1, hair: 'side', hairColor: 0, outfit: 1, beard: 'stubble', glasses: true, accessory: 'mic', mood: 'smug', tieColor: '#c7a03a' } },
  nour: { name_ar: 'نور — تحليل بهدوء', name_en: 'Nour — calm charts', role_ar: 'محللة مستقلة', role_en: 'Independent analyst', av: { gender: 'f', skin: 0, hijab: true, hijabColor: '#22553f', outfit: 0, glasses: true, mood: 'neutral' } },
  kiosk: { name_ar: 'عم رجب بتاع الجرايد', name_en: 'Ragab the newsagent', role_ar: 'كشك الجرايد قدام البورصة', role_en: 'Newsstand by the exchange', av: { gender: 'm', skin: 3, hair: 'bald', hairColor: 3, outfit: 5, beard: 'stubble', age: 'old', mood: 'happy' } },
  coworker: { name_ar: 'هاني — زميل الشغل', name_en: 'Hany — coworker', role_ar: 'شلة الشغل', role_en: 'Work crew', av: { gender: 'm', skin: 2, hair: 'buzz', hairColor: 1, outfit: 1, tie: false, style: 'casual', mood: 'happy' } },
  shadow: { name_ar: 'رقم مجهول', name_en: 'Unknown number', role_ar: '؟', role_en: '?', av: { gender: 'm', skin: 4, hair: 'short', hairColor: 0, outfit: 1, glasses: true, glassesColor: '#000', beard: 'stubble', mood: 'smug', tieColor: '#111' } },
  goldsmith: { name_ar: 'الحاج عطية الصايغ', name_en: 'Hajj Attia the goldsmith', role_ar: 'محل دهب في الصاغة من أيام أبوه', role_en: 'Family gold shop in the souk', av: { gender: 'm', skin: 2, hair: 'bald', hairColor: 3, outfit: 5, beard: 'beard', glasses: true, age: 'old', accessory: 'beads', mood: 'happy' } },
  cryptobro: { name_ar: 'زياد "كريبتو"', name_en: 'Ziad "Crypto"', role_ar: 'تاجر USDT على تطبيقات الـ P2P', role_en: 'P2P USDT trader', av: { gender: 'm', skin: 1, hair: 'curly', hairColor: 0, outfit: 2, style: 'casual', tie: false, accessory: 'phone', beard: 'stubble', mood: 'smug' } },
  fxcoach: { name_ar: 'الكوتش مازن — "حرية مالية"', name_en: 'Coach Mazen — "financial freedom"', role_ar: 'بيبيع كورسات فوركس ووكيل بروكر أوفشور', role_en: 'Sells forex courses, introduces an offshore broker', av: { gender: 'm', skin: 2, hair: 'side', hairColor: 0, outfit: 1, glasses: true, glassesColor: '#000', accessory: 'phone', mood: 'smug', tieColor: '#c7a03a' } },
  neighbor: { name_ar: 'طنط أم حسن', name_en: 'Auntie Umm Hassan', role_ar: 'الجارة — بتنظم جمعيات الحي', role_en: 'Neighbour who runs savings circles', av: { gender: 'f', skin: 2, hijab: true, hijabColor: '#7a3a2a', outfit: 4, age: 'old', mood: 'happy' } },
  journalist: { name_ar: 'منة — صحفية اقتصادية', name_en: 'Menna — reporter', role_ar: 'جريدة صدى البورصة', role_en: 'Sada El Borsa', av: { gender: 'f', skin: 1, hair: 'long', hairColor: 0, outfit: 3, glasses: true, accessory: 'pen', mood: 'neutral' } },
  professor: { name_ar: 'د. عصمت', name_en: 'Prof. Esmat', role_ar: 'أستاذ الاستثمار في الجامعة', role_en: 'Investment professor', av: { gender: 'm', skin: 1, hair: 'side', hairColor: 3, outfit: 1, glasses: true, beard: 'beard', age: 'old', mood: 'neutral', tieColor: '#3a2a6a' } },
  cousin: { name_ar: 'شادي — ابن عمك', name_en: 'Shady — your cousin', role_ar: 'من البلد، عنده "فرص" دايمًا', role_en: 'Always has an "opportunity"', av: { gender: 'm', skin: 3, hair: 'buzz', hairColor: 0, outfit: 5, beard: 'mustache', style: 'casual', tie: false, mood: 'smug' } },
  host: { name_ar: 'ريم — مذيعة "بورصة تي في"', name_en: 'Reem — Boursa TV host', role_ar: 'برنامج "الجرس"', role_en: 'The show "The Bell"', av: { gender: 'f', skin: 1, hair: 'bob', hairColor: 0, outfit: 2, accessory: 'mic', mood: 'happy' } },
};
/** Phone contact key → npc (some numbers are people we never meet face to face). */
export const npcOf = (key) => NPC[key] || NPC.shadow;

export const LOCATIONS = {
  exchange: { ar: 'البورصة', en: 'The Exchange', icon: '🏛️', amb: 'floor' },
  broker: { ar: 'شركة السمسرة', en: 'Brokerage', icon: '💼', amb: 'office' },
  bank: { ar: 'البنك', en: 'Bank', icon: '🏦', amb: 'bank' },
  cafe: { ar: 'قهوة البورصة', en: 'The Café', icon: '☕', amb: 'cafe' },
  research: { ar: 'مركز الأبحاث', en: 'Research House', icon: '📊', amb: 'office' },
  regulator: { ar: 'الهيئة (الرقابة)', en: 'Regulator', icon: '⚖️', amb: 'office' },
  kiosk: { ar: 'كشك الجرايد', en: 'Newsstand', icon: '📰', amb: 'street' },
  souk: { ar: 'الصاغة والصرافة', en: 'Gold souk', icon: '🥇', amb: 'street' },
  studio: { ar: 'استوديو بورصة تي في', en: 'Boursa TV studio', icon: '📺', amb: 'studio' },
  home: { ar: 'البيت', en: 'Home', icon: '🏠', amb: 'none' },
};
