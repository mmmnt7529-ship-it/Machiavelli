# -*- coding: utf-8 -*-
"""
Scene spec: the single source for both renderers
(the After Effects ExtendScript and the HTML/MP4 preview).

Each element's "at" is a word spoken in the VO for that scene (first match);
build_spec.py turns it into seconds from the Microsoft TTS word timestamps, so
every element lands exactly on its word.
"""

PALETTE = {
    "bg": "#060A14",
    "navy": "#0B1630",
    "gold": "#FFC21A",
    "red": "#FF3B4E",
    "green": "#00E08A",
    "cyan": "#29C6FF",
    "white": "#F5F7FB",
    "muted": "#9AA7BF",
}

FONTS = {
    # PostScript names (what After Effects needs)
    "display": "Lalezar-Regular",   # headline: tall, heavy, distinctive
    "number": "Alexandria-Black",   # numbers: wide and heavy
    "body": "Cairo-Black",          # labels, cards
}

TICKER = [
    ("داو جونز", "49,148", "▼ 3.13%", "red"),
    ("S&P 500", "7,046", "▼ 2.91%", "red"),
    ("ناسداك", "23,334", "▼ 3.03%", "red"),
    ("EGX30", "50,725", "▼ 0.44%", "red"),
    ("EGX70", "17,062", "▲ 0.27%", "green"),
    ("الفايدة الأمريكية", "4.00–4.25%", "▲ 0.25%", "gold"),
    ("برنت", "< 90$", "▼", "red"),
    ("التضخم الأمريكي", "3.7%", "سنوي", "gold"),
]

SCENES = [
    {
        "id": "s01_hook", "icon": "bolt", "tint": "red", "image": "s01_hook.jpg",
        "image_prompt": "Wall Street sign and New York Stock Exchange facade with huge American flag at dusk, "
                        "dramatic cinematic light, red stock ticker reflections on wet street, photorealistic, 35mm",
        "elements": [
            {"type": "kicker", "at": "قرار", "text": "ملخص البورصة  |  9 – 10 ديسمبر 2026"},
            {"type": "headline", "at": "قرار", "text": "قرار واحد في واشنطن", "color": "white", "size": 1.25, "y": 0.34},
            {"type": "counter", "at": "داو", "from": 0, "to": -1586, "decimals": 0, "suffix": "", "label": "نقطة خسرها داو جونز في يوم واحد", "color": "red", "arrow": "down", "y": 0.58, "out": "المفاجأة"},
            {"type": "headline", "at": "المفاجأة", "text": "والبورصة المصرية... لسه ما شافتش الصدمة!", "color": "gold", "size": 1.0, "y": 0.64},
        ],
    },
    {
        "id": "s02_fed", "icon": "fed", "tint": "gold", "image": "s02_fed.jpg",
        "image_prompt": "Federal Reserve Marriner Eccles building in Washington DC, neoclassical marble facade, "
                        "overcast winter light, photorealistic news photo, 35mm, shallow depth",
        "elements": [
            {"type": "kicker", "at": "الأربعاء", "text": "الفيدرالي الأمريكي  •  الأربعاء 9 ديسمبر"},
            {"type": "headline", "at": "رفع", "text": "رفع الفايدة ربع في المية", "color": "white", "size": 1.1, "y": 0.30},
            {"type": "rate", "at": "لأربعة", "from": 4.00, "to": 4.25, "label": "نطاق الفايدة الجديد", "note": "بالإجماع  12 – 0", "y": 0.52, "out": "لمّح"},
            {"type": "pill", "at": "لمّح", "text": "زيادتين كمان متوقعين في 2027", "color": "red", "dots": 2, "y": 0.55},
            {"type": "headline", "at": "يعني", "text": "الفلوس هتغلى أكتر", "color": "gold", "size": 0.9, "y": 0.76},
        ],
    },
    {
        "id": "s03_wallst", "icon": "wallst", "tint": "red", "image": "s03_wallst.jpg",
        "image_prompt": "stressed stock traders on the New York Stock Exchange trading floor looking at screens full of red "
                        "falling numbers, motion, photorealistic photojournalism, 35mm, dramatic",
        "elements": [
            {"type": "kicker", "at": "الخميس", "text": "وول ستريت  •  الخميس 10 ديسمبر"},
            {"type": "pill", "at": "التضخم", "text": "التضخم الأمريكي 3.7% سنويًا", "color": "gold", "y": 0.25, "out": "أسوأ"},
            {"type": "cards", "at": "داو", "items": [
                {"name": "داو جونز", "value": "49,148.59", "chg": "-3.13%", "color": "red"},
                {"name": "S&P 500", "value": "7,046.57", "chg": "-2.91%", "color": "red"},
                {"name": "ناسداك", "value": "23,334.34", "chg": "-3.03%", "color": "red"},
            ], "y": 0.48},
            {"type": "chart", "at": "وقع", "points": [0.62, 0.66, 0.60, 0.70, 0.67, 0.72, 0.69, 0.55, 0.42, 0.30, 0.22], "color": "red", "label": "مسار داو جونز يوم الخميس", "y": 0.745},
            {"type": "pill", "at": "أسوأ", "text": "أسوأ يوم من أول نوفمبر", "color": "red", "y": 0.25},
        ],
    },
    {
        "id": "s04_ai", "icon": "ai", "tint": "cyan", "image": "s04_ai.jpg",
        "image_prompt": "close-up of a high-end AI GPU chip on a server board inside a dark data center, cyan and red rim "
                        "light, macro photography, photorealistic, dramatic",
        "elements": [
            {"type": "kicker", "at": "وقلق", "text": "الذكاء الاصطناعي"},
            {"type": "headline", "at": "الذكاء", "text": "قلق الـ AI رجع تاني", "color": "white", "size": 1.15, "y": 0.30},
            {"type": "pill", "at": "إنفيديا", "text": "سهم Nvidia قرب أقل مستوى له في 2026", "color": "red", "y": 0.56, "out": "وتسعين"},
            {"type": "ring", "at": "وتسعين", "value": 95, "label": "من أسهم S&P 500 قفلت باللون الأحمر", "color": "red", "y": 0.62},
        ],
    },
    {
        "id": "s05_gold", "icon": "gold", "tint": "gold", "image": "s05_gold.jpg",
        "image_prompt": "stack of shiny gold bullion bars in a vault, warm dramatic light, dark background, "
                        "photorealistic product photography, 50mm",
        "elements": [
            {"type": "kicker", "at": "والدهب", "text": "الذهب"},
            {"type": "equation", "at": "فلما", "left": "فايدة أعلى", "right": "ضغط على الدهب", "color": "gold", "y": 0.32},
            {"type": "counter", "at": "والأونصة", "from": 3850, "to": 3700, "decimals": 0, "prefix": "~", "suffix": "$", "label": "أونصة الذهب بعد القرار", "color": "gold", "arrow": "down", "y": 0.60},
        ],
    },
    {
        "id": "s06_oil", "icon": "oil", "tint": "cyan", "image": "s06_oil.jpg",
        "image_prompt": "huge crude oil tanker sailing through the Strait of Hormuz at sunset, warship silhouette in distance, "
                        "hazy golden sea, photorealistic aerial news photo",
        "elements": [
            {"type": "kicker", "at": "البترول", "text": "البترول  •  مضيق هرمز"},
            {"type": "headline", "at": "رغم", "text": "توتر في هرمز... والبترول بينزل؟!", "color": "white", "size": 1.0, "y": 0.30},
            {"type": "counter", "at": "برنت", "from": 97, "to": 89.9, "decimals": 1, "prefix": "< ", "suffix": "$", "label": "خام برنت للبرميل", "color": "red", "arrow": "down", "display": "< 90$", "y": 0.56},
            {"type": "pill", "at": "مراهن", "text": "السوق مراهن على فائض في المعروض", "color": "cyan", "y": 0.80},
        ],
    },
    {
        "id": "s07_egypt", "icon": "egypt", "tint": "gold", "image": "s07_egypt.jpg",
        "image_prompt": "Cairo downtown skyline with the Nile and Cairo Tower at golden hour, modern Egyptian financial "
                        "district, photorealistic cinematic aerial, 35mm",
        "elements": [
            {"type": "kicker", "at": "وإحنا", "text": "البورصة المصرية  •  9 و10 ديسمبر"},
            {"type": "counter", "at": "خسرت", "from": 0, "to": -42.6, "decimals": 1, "suffix": "", "label": "مليار جنيه خسارة القيمة السوقية في جلستين", "color": "red", "arrow": "down", "y": 0.45, "out": "إي"},
            {"type": "cards", "at": "إي", "items": [
                {"name": "EGX30", "value": "50,725", "chg": "-0.44%", "color": "red"},
                {"name": "EGX70", "value": "17,062", "chg": "+0.27%", "color": "green"},
            ], "y": 0.38},
            {"type": "bars", "at": "الأجانب", "items": [
                {"name": "الأجانب", "value": -449.7, "text": "صافي بيع 450 مليون جنيه", "color": "red"},
                {"name": "المصريين والعرب", "value": 449.7, "text": "صافي شراء", "color": "green"},
            ], "y": 0.70},
        ],
    },
    {
        "id": "s08_twist", "icon": "clock", "tint": "red", "image": "s08_twist.jpg",
        "image_prompt": "Egyptian Exchange trading hall at night, empty, big electronic stock board glowing, "
                        "moody cinematic light, photorealistic, 35mm",
        "elements": [
            {"type": "kicker", "at": "خد", "text": "النقطة اللي محدش واخد باله منها"},
            {"type": "timeline", "at": "اتنين", "marks": [
                {"time": "2:30 م", "label": "إغلاق البورصة المصرية", "color": "gold"},
                {"time": "4:30 م", "label": "افتتاح وول ستريت… والانهيار", "color": "red"},
            ], "note": "بتوقيت القاهرة  •  الخميس 10 ديسمبر", "y": 0.40, "out": "السؤال"},
            {"type": "headline", "at": "الصدمة", "text": "الصدمة لسه ما اتسعّرتش عندنا", "color": "gold", "size": 1.0, "y": 0.76, "out": "السؤال"},
            {"type": "question", "at": "السؤال", "text": "الأحد: الأجانب هيكمّلوا بيع؟ ولا المحلي هيصد الضربة؟", "color": "white"},
        ],
    },
    {
        "id": "s09_outro", "icon": "bell", "tint": "gold", "image": "s09_outro.jpg",
        "image_prompt": "glowing stock market candlestick chart on a large screen reflected in a dark glass office window at night, "
                        "Cairo city lights bokeh, photorealistic, cinematic",
        "elements": [
            {"type": "endcard", "at": "تابعنا", "y": 0.30},
            {"type": "headline", "at": "تفهم", "text": "افهم السوق... قبل ما يتحرك", "color": "white", "size": 1.0, "y": 0.60},
            {"type": "disclaimer", "at": "تحليل", "text": "المحتوى تحليلي وليس توصية بالشراء أو البيع",
             "sources": "المصادر: CNBC • CBS News • Yahoo Finance • مباشر • أموال الغد • اليوم السابع", "y": 0.76},
        ],
    },
]
