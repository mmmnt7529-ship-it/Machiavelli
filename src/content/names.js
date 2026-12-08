// Name parts for generated (fictional) people: board members, clients in KYC files, clerks.
// Random combinations of very common first names and family names — never a specific real person.

export const FIRST_M = ['أحمد', 'محمد', 'محمود', 'مصطفى', 'عمرو', 'شريف', 'هشام', 'طارق', 'كريم', 'وليد', 'ياسر', 'عادل', 'سامح', 'حسام', 'إيهاب', 'أيمن', 'رامي', 'خالد', 'عصام', 'مجدي', 'نبيل', 'حاتم', 'زياد', 'يوسف', 'عمر', 'إسلام', 'سيف', 'مروان', 'باسم', 'جمال'];
export const FIRST_F = ['منى', 'دينا', 'ريم', 'سارة', 'نهى', 'هبة', 'رانيا', 'إيمان', 'مروة', 'شيماء', 'نادية', 'هالة', 'ياسمين', 'سلمى', 'نورا', 'داليا', 'غادة', 'ليلى', 'مي', 'آية'];
export const FAMILY = ['الشناوي', 'البدري', 'عبد الحميد', 'الجمال', 'فهمي', 'رضوان', 'الدسوقي', 'السيوفي', 'المنياوي', 'الحلواني', 'عزمي', 'نصار', 'البنا', 'الطوخي', 'شلبي', 'الزيات', 'المهدي', 'العشري', 'قنديل', 'الأنصاري', 'السباعي', 'الفقي', 'حجازي', 'العطار', 'الصيرفي', 'منصور', 'الشافعي', 'زهران', 'الخولي', 'الدمرداش'];
export const FIRST_M_EN = { 'أحمد': 'Ahmed', 'محمد': 'Mohamed', 'محمود': 'Mahmoud', 'مصطفى': 'Mostafa', 'عمرو': 'Amr', 'شريف': 'Sherif', 'هشام': 'Hesham', 'طارق': 'Tarek', 'كريم': 'Karim', 'وليد': 'Walid', 'ياسر': 'Yasser', 'عادل': 'Adel', 'سامح': 'Sameh', 'حسام': 'Hossam', 'إيهاب': 'Ehab', 'أيمن': 'Ayman', 'رامي': 'Ramy', 'خالد': 'Khaled', 'عصام': 'Essam', 'مجدي': 'Magdy', 'نبيل': 'Nabil', 'حاتم': 'Hatem', 'زياد': 'Ziad', 'يوسف': 'Youssef', 'عمر': 'Omar', 'إسلام': 'Eslam', 'سيف': 'Seif', 'مروان': 'Marwan', 'باسم': 'Bassem', 'جمال': 'Gamal' };
export const CITIES = ['مدينة نصر', 'المعادي', 'الدقي', 'مصر الجديدة', 'الشيخ زايد', 'التجمع الخامس', 'سموحة', 'المنصورة', 'طنطا', 'الزقازيق', 'أسيوط', 'المهندسين', 'حدائق الأهرام', 'شبرا', 'العجوزة', 'الهرم', 'بورسعيد', 'دمياط الجديدة'];
export const STREETS = ['ش التحرير', 'ش عباس العقاد', 'ش مكرم عبيد', 'ش الثورة', 'ش جامعة الدول', 'ش النصر', 'ش ٩', 'ش البحر', 'ش الجلاء', 'ش الهرم', 'ش السودان', 'ش النزهة'];
export const JOBS = ['محاسب', 'مهندس', 'طبيب', 'رجل أعمال', 'موظف حكومي', 'تاجر', 'ربة منزل', 'طالب', 'مدير مبيعات', 'محامي', 'صاحب شركة استيراد', 'مدرس', 'صيدلي', 'على المعاش'];

export function personName(rng, { female = false, family = null } = {}) {
  const first = rng.pick(female ? FIRST_F : FIRST_M);
  const father = rng.pick(FIRST_M);
  const fam = family || rng.pick(FAMILY);
  return { first, father, family: fam, full: `${first} ${father} ${fam}` };
}

export function phone(rng) {
  const pre = rng.pick(['010', '011', '012', '015']);
  let s = pre;
  for (let i = 0; i < 8; i++) s += rng.int(0, 9);
  return s;
}

export function address(rng) {
  return `${rng.int(2, 120)} ${rng.pick(STREETS)}، ${rng.pick(CITIES)}`;
}

export function nationalId(rng, year = null) {
  const y = year ?? rng.int(1960, 2003);
  const c = y >= 2000 ? '3' : '2';
  const yy = String(y % 100).padStart(2, '0');
  let s = c + yy + String(rng.int(1, 12)).padStart(2, '0') + String(rng.int(1, 28)).padStart(2, '0') + String(rng.int(1, 35)).padStart(2, '0');
  for (let i = 0; i < 5; i++) s += rng.int(0, 9);
  return s;
}
