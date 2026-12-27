# قالب فيديوهات ميكافيلي الثابت (1080×1920)
- `kit.js`: الهوية (أزرق/ليموني/ورقي/أسود + مرجاني للنزول)، خط Lalezar بالكشيدة + Alexandria، الوش المكعبات، أرقام 3D، صور في دايرة، منحنى السعر الحقيقي.
- `main.js` + `ep.json`: مشاهد الحلقة 1 ومواعيدها. `data.py`: أسعار السنة من ياهو معدلة بالأسهم المجانية؛ لازم تتطابق مع TradingView (Perf.YTD) قبل أي رندر.
- `glyph.py`: أي كلمة جديدة بخط العرض تتضاف في `KS` وتتشغل تاني. `audio.py`: موسيقى ومؤثرات (full / voice).
- تشغيل: `npm i` ثم `node shot.js s 5 10` للقطات، و`node shot.js v 60 0 2790 out.mp4` للرندر (60 فريم أصلي).
## مصادر صور الحلقة 1 (Wikimedia Commons)
Glass of milk + router: Santeri Viinamäki (CC BY-SA 4.0) · Cairo Traffic: Wex Major 98 (CC BY-SA 4.0) · Kiosk: Simongandrew (CC BY-SA 4.0) · Croissants: yisris (CC BY 2.0) · Late Night Wifi: Isabell Winter (CC0) · Telecom Egypt building: Mohamed Ouda (CC BY-SA 4.0)
## من الحلقة 2: الفيديو بيتركب على فويس المالك
1. `tr.py` (faster-whisper small، wav 16k) يطلع مواعيد الكلمات. 2. `cut.py` ينضف الصوت ويقصر السكتات ويكتب `cues02.json`.
3. `ep02.js`: كل مشهد مربوط باسم الجملة (`q('P')`) أو الكلمة (`w('U',40.56)` = الوقت في التسجيل الأصلي). `PAGE=ep02.html node shot.js ...`
4. `audio02.py`: موسيقى بتوطى تحت الصوت (الصوت أعلى بحوالي 10 dB) + المؤثرات. الإخراج 60 فريم.
## ملخص الجلسة اليومي (`wrap.js`)
كل الأرقام والتوقيتات في `wrap.json`، والصوت `audio_wrap.py` (نسخة كاملة + نسخة هادية للتعليق الصوتي). اسم السهم الأول والأنشط كلمات Lalezar: تتضاف في `glyph.py` (`KS`) وتتغير في مشاهد D وG.
الأرقام: TradingView (شمعة النهارده، ثابتة في قراءتين، وإقفالها السابق = آخر إقفال عند ياهو) + تقارير الإقفال المنشورة للمؤشر ورأس المال وعدد الطالع والنازل (عدّ TradingView بيشمل أوراق زيادة، فماينفعش يتقال كعدد رسمي).

بفويس المالك: `cut_wrap.py voice.mp3` (مواعيد الجمل `S` بتتظبط من التسجيل) يكتب التوقيتات في `wrap.json`، وبعدها `wrap.js` + `audio_wrap_vo.py`. نسخة الموسيقى القديمة `wrap_music.js`.
