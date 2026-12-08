// Café cinema: ORIGINAL short black-and-white comedies in the style of 1950s Egyptian films.
// Every film, studio, star and line here is invented for the game; none depicts a real actor,
// film or song. Each film is a few intertitle scenes that end with a market lesson.

export const STUDIO = { ar: 'ستوديو النجمة الفضية', en: 'Silver Star Studio' };

// fictional stars (pixel avatars, shown in grayscale)
export const STARS = {
  hammouda: { ar: 'حمّودة كَشكَش', en: 'Hammouda Kashkash', tag_ar: 'ملك الضحك', tag_en: 'King of laughs', av: { gender: 'm', skin: 2, hair: 'curly', hairColor: 0, outfit: 4, tie: false, beard: 'mustache', mood: 'happy' } },
  zubaida: { ar: 'زُبيدة هانم', en: 'Zubaida Hanem', tag_ar: 'سيدة الشاشة المتكبرة', tag_en: 'The haughty grande dame', av: { gender: 'f', skin: 1, hair: 'bun', hairColor: 0, outfit: 2, accessory: 'beads', age: 'old', mood: 'smug' } },
  dahshan: { ar: 'المعلم دَهشان', en: 'Moallem Dahshan', tag_ar: 'المعلم اللي مبيتعلمش', tag_en: 'The boss who never learns', av: { gender: 'm', skin: 3, hair: 'bald', hairColor: 3, outfit: 5, beard: 'mustache', accessory: 'beads', mood: 'smug' } },
  fattouh: { ar: 'فتّوح بيه', en: 'Fattouh Bey', tag_ar: 'الشرير الأنيق', tag_en: 'The dapper villain', av: { gender: 'm', skin: 1, hair: 'side', hairColor: 0, outfit: 1, beard: 'mustache', glasses: true, glassesColor: '#000', mood: 'smug', tieColor: '#111' } },
  naanaa: { ar: 'نُعنُعة', en: 'Naanaa', tag_ar: 'دلوعة السينما', tag_en: 'The darling of the screen', av: { gender: 'f', skin: 1, hair: 'curly_long', hairColor: 0, outfit: 3, mood: 'happy' } },
  sheikh: { ar: 'الشيخ بَرعي', en: 'Sheikh Barai', tag_ar: 'صوت العقل', tag_en: 'The voice of reason', av: { gender: 'm', skin: 2, hair: 'short', hairColor: 3, outfit: 4, beard: 'beard', glasses: true, age: 'old', tie: false, mood: 'neutral' } },
};

// scenes: [starKey | null (narrator card), ar, en]
export const FILMS = [
  {
    id: 'hammouda', year: 1951, star: 'hammouda', co: 'sheikh',
    ar: 'حمّودة في البورصة', en: 'Hammouda Goes to the Bourse',
    tag_ar: 'الحلاق قاله… والحلاق عمره ما كدب!', tag_en: 'The barber told him… and the barber never lies!',
    scenes: [
      [null, 'القاهرة — صالون الحلاقة، الساعة ١٠ الصبح', 'Cairo — the barber shop, 10 a.m.'],
      ['hammouda', 'يا أسطى، إنت بتقول سهم "القطن الأبيض" هيطير؟ طب أبيع العجلة وأشتري!', 'You say "White Cotton" will fly? I\'ll sell my bicycle and buy!'],
      ['sheikh', 'يا ابني الحلاق بيفهم في الدقون… مش في الميزانيات.', 'Son, a barber knows beards… not balance sheets.'],
      ['hammouda', 'ده قالي سر خطير! جوز خالة مرات ابن عم الساعي سمعها في الأسانسير!', 'He told me a great secret! The doorman\'s cousin\'s aunt heard it in the lift!'],
      [null, 'بعد أسبوع…', 'One week later…'],
      ['hammouda', 'السهم نزل والحلاق قفل المحل وراح المصيف! 😭 والعجلة؟ العجلة راحت!', 'The stock fell and the barber closed shop for the summer! 😭 And my bicycle? Gone!'],
    ],
    moral_ar: 'الإشاعة مش تحليل. اسأل: المعلومة دي مصدرها إيه؟ وهل اتنشرت إفصاح رسمي؟', moral_en: 'A rumour isn\'t analysis. Ask: where did it come from — was it officially disclosed?',
  },
  {
    id: 'zubaida', year: 1953, star: 'zubaida', co: 'naanaa',
    ar: 'زبيدة هانم والسهم الطاير', en: 'Zubaida Hanem and the Flying Share',
    tag_ar: 'حفلة شاي… وسهم بيتنفخ زي البالونة', tag_en: 'A tea party… and a share pumped like a balloon',
    scenes: [
      [null, 'سراي زبيدة هانم — حفلة الخميس', 'Zubaida Hanem\'s mansion — the Thursday party'],
      ['zubaida', 'يا هوانم، اشتروا "مطاحن النسيم" كلكم… أنا عاملة حسابي إنه يوصل للسما!', 'Ladies, all of you buy "Naseem Mills"… I expect it to reach the sky!'],
      ['naanaa', 'طب حضرتك اشتريتي إمتى يا هانم؟', 'And when did you buy, Hanem?'],
      ['zubaida', 'أنا؟ من شهر… بس ده مش موضوعنا يا حبيبتي 🙂', 'Me? A month ago… but that\'s beside the point, darling 🙂'],
      [null, 'تاني يوم الصبح: الهوانم بيشتروا… وزبيدة هانم بتبيع', 'Next morning: the ladies buy… and Zubaida Hanem sells'],
      ['naanaa', 'السهم وقع والهانم سافرت أوروبا! ده اسمه إيه ده؟', 'The share crashed and Hanem left for Europe! What is this called?'],
    ],
    moral_ar: 'ده "تضخيم وتصريف" (Pump & Dump): اللي بيزقّك تشتري غالبًا بيبيعلك. ممنوع قانونًا.', moral_en: 'That\'s a pump & dump: whoever pushes you to buy is often selling to you. It is illegal.',
  },
  {
    id: 'dahshan', year: 1955, star: 'dahshan', co: 'hammouda',
    ar: 'المعلم دهشان مليونير ليوم واحد', en: 'Moallem Dahshan, Millionaire for a Day',
    tag_ar: 'الصبح مليونير… وبالليل بيدور على الفكة', tag_en: 'A millionaire by morning… hunting for change by night',
    scenes: [
      [null, 'وكالة المعلم دهشان — الساعة ١٠:٠٠', 'Moallem Dahshan\'s depot — 10:00'],
      ['dahshan', 'السمسار قالي أشتري بفلوسي وفلوس الشركة كمان… اسمها "مارچن"! يعني فلوس ببلاش!', 'The broker said buy with my money and the firm\'s too… it\'s called "margin"! Free money!'],
      ['hammouda', 'ببلاش؟ يا معلم مفيش حاجة ببلاش غير الهوا… وحتى الهوا عليه فايدة!', 'Free? Nothing\'s free but air, boss… and even air charges interest!'],
      [null, 'الساعة ١٢: السهم طالع ٥٪ والمعلم بيوزّع شربات', 'Noon: the stock is up 5% and the boss hands out sherbet'],
      [null, 'الساعة ٢: السهم نازل ١٠٪', '2 p.m.: the stock is down 10%'],
      ['dahshan', 'إيه "طلب تغطية" ده؟! وبيعوا الأسهم من غير ما يسألوني؟! هاتوا الشربات تاني!', 'What\'s a "margin call"?! They sold my shares without asking?! Bring the sherbet back!'],
    ],
    moral_ar: 'الرافعة بتكبّر الخسارة زي المكسب، ولو الضمان نزل السمسار بيبيع غصب عنك.', moral_en: 'Leverage magnifies losses like gains; if collateral drops the broker force-sells.',
  },
  {
    id: 'fattouh', year: 1956, star: 'fattouh', co: 'naanaa',
    ar: 'فتّوح بيه والشركة اللي في الهوا', en: 'Fattouh Bey and the Company in the Air',
    tag_ar: 'شركة ليها مكتب فخم… ومصنع مش موجود', tag_en: 'A firm with a grand office… and a factory that doesn\'t exist',
    scenes: [
      [null, 'مكتب فخم في وسط البلد — سجاد عجمي ونجفة', 'A grand downtown office — Persian rugs and a chandelier'],
      ['fattouh', 'شركة "الواحة الذهبية" هتزرع الصحرا كلها بطيخ! الأرباح ١٠٠٪ في السنة!', '"Golden Oasis" will plant the whole desert with watermelons! 100% a year!'],
      ['naanaa', 'طب ممكن أشوف الميزانية؟ والمزرعة فين بالظبط؟', 'May I see the balance sheet? And where exactly is the farm?'],
      ['fattouh', 'الميزانية… عند الترزي بيكويها. والمزرعة… ورا الشمس على طول يمين.', 'The balance sheet… is at the tailor being pressed. The farm… straight on past the sun, then right.'],
      [null, 'نعنعة راحت تسأل في سجل الشركات', 'Naanaa went to check the company registry'],
      ['naanaa', 'الشركة مش مسجلة أصلًا! يا بوليس! 🚓', 'The company isn\'t even registered! Police! 🚓'],
    ],
    moral_ar: 'وعد بعائد ثابت عالي + مفيش قوايم مالية = نصب. اتأكد من الترخيص والإفصاحات قبل ما تدفع.', moral_en: 'A high guaranteed return + no financial statements = fraud. Check the licence and disclosures first.',
  },
  {
    id: 'naanaa', year: 1958, star: 'naanaa', co: 'sheikh',
    ar: 'نُعنُعة والجمعية', en: 'Naanaa and the Savings Circle',
    tag_ar: 'كل البيض في سلة واحدة… والسلة وقعت', tag_en: 'All the eggs in one basket… and the basket fell',
    scenes: [
      [null, 'حارة السيدة — بيت نعنعة', 'An old Cairo alley — Naanaa\'s house'],
      ['naanaa', 'قبضت الجمعية! ١٢ شهر تحويش… هحطهم كلهم في سهم واحد بس، عشان يبقى مركّز!', 'I collected the savings circle! 12 months of saving… all into one share, to be focused!'],
      ['sheikh', 'يا بنتي، اللي يحط كل فلوسه في حتة واحدة… لو الحتة دي اتكسرت يبات من غير عشا.', 'My girl, whoever puts all his money in one place… if that place breaks, he sleeps without supper.'],
      ['naanaa', 'وأعمل إيه يعني؟', 'So what should I do?'],
      ['sheikh', 'سيبي فلوس الطوارئ على جنب، وقسّمي الباقي على كذا حاجة مختلفة… واصبري.', 'Keep an emergency fund aside, split the rest across different things… and be patient.'],
      [null, 'وعاشت نعنعة في تبات ونبات… ومحفظتها متنوعة', 'And Naanaa lived happily ever after… with a diversified portfolio'],
    ],
    moral_ar: 'التنويع + صندوق طوارئ = تنام مرتاح. سهم واحد بكل فلوسك مخاطرة كبيرة.', moral_en: 'Diversification + an emergency fund = sound sleep. One stock with all your money is big risk.',
  },
  {
    id: 'groom', year: 1959, star: 'hammouda', co: 'dahshan',
    ar: 'عريس بالجرام', en: 'A Groom by the Gram',
    tag_ar: 'الشبكة غليت… والعريس بيحسب بالمللي', tag_en: 'The wedding gold went up… and the groom counts every milligram',
    scenes: [
      [null, 'محل دهب في الصاغة', 'A gold shop in the souk'],
      ['dahshan', 'الشبكة دي ٢٠ جرام عيار ٢١، والمصنعية ٣٠٠ جنيه للجرام يا عريس.', 'This set is 20 grams of 21 karat, and the making fee is 300 a gram, groom.'],
      ['hammouda', '٣٠٠ للجرام؟! ده الشغل ده أغلى من الدهب نفسه! هو مين اللي صنّعه، المهندس بتاع الأهرامات؟', '300 a gram?! The work costs more than the gold! Who made it, the pyramids\' engineer?'],
      ['dahshan', 'ولو رجّعته بكرة هشتريه منك بسعر الجرام بس… من غير المصنعية 😏', 'And if you return it tomorrow I\'ll buy it back at the gram price only… no making fee 😏'],
      ['hammouda', 'يعني أخسر قبل ما ألبسها؟ طب أنا عايز سبيكة… وأحطها في إيد العروسة!', 'So I lose before she even wears it? Then I want a bar… and I\'ll put it on her finger!'],
    ],
    moral_ar: 'المصنعية والفرق بين سعر البيع والشرا بيتخصموا منك. للادخار، السبائك والجنيهات مصنعيتها أقل.', moral_en: 'Making fees and the buy/sell spread come out of your pocket. For saving, bars and coins carry lower fees.',
  },
];

export const FILM_BY_ID = Object.fromEntries(FILMS.map((f) => [f.id, f]));

// an ORIGINAL comic monologue for the "monolog" radio channel (lyrics written for the game)
export const MONOLOG = {
  title_ar: 'مونولوج "يا سهمي يا طاير"', title_en: 'Monologue: "Oh My Flying Share"',
  lines_ar: [
    'اشتريت السهم الصبح وقلت ده هيطير…',
    'لقيته الضهر نازل زي الأسانسير!',
    'قالولي استنى بكرة يرجعلك يا أمير…',
    'جه بكرة… وبعده… وأنا لسه بستنى في الطابور الكبير 🎵',
    'يا اللي بتسمع كلامي، خد مني الحكمة دي:',
    'متشتريش بقلبك… اشتري بعقلك يا سيدي!',
  ],
  lines_en: [
    'I bought the share at dawn and said: it\'s going to fly…',
    'By noon it was going down like a lift, oh my!',
    'They said wait till tomorrow, it\'ll bounce back, you\'ll see…',
    'Tomorrow came… and the next… and I\'m still in the queue 🎵',
    'You who hear my song, take this wisdom along:',
    'Don\'t buy with your heart… buy with your head, sir!',
  ],
};
