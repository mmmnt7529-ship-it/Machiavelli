"""🧭 Admin screens for the growth work: audit, checkouts, funnel, revenue detail, products, retention, insights, consents, the button
dashboard inside Telegram, and the 20:30 report. Read-only: everything is computed from the live records when the screen opens."""
from __future__ import annotations

import csv
import io
from datetime import datetime, timedelta, timezone
from html import escape

from . import campaign as CP, care as CARE, crm as CRM, crm_insight as IN, pro as PRO, vip as V

M = IN.MARK
PERIODS = {"1": ("النهارده", 1), "7": ("7 أيام", 7), "30": ("30 يوم", 30), "all": ("كل المسجل", 3650)}


def _who(state: dict, uid) -> str:
    return f"{escape((state.get('users', {}).get(str(uid)) or {}).get('name') or 'عضو')} <code>{uid}</code>"


def _stamp(state: dict) -> str:
    o = CRM.origin(state)
    return f"{'✅ بيانات الإنتاج' if o['env'] == 'production' else '⚠️ بيئة تجربة، مش الإنتاج'} · {datetime.now(CRM.TZ):%Y-%m-%d %H:%M:%S}"


KEY = "✅ متأكد · 🟡 جزء بس متسجل · ⭕ صفر فعلي · ⬜ مش بيتسجل · ❔ مش معروف"


def audit(state: dict) -> str:
    ids, adm = IN.known(state), IN._admins(state)
    stopped, sleep = set(state.get("stopped", [])), CARE.asleep(state)
    con = sum(1 for p in CRM.S(state)["leads"].values() if p.get("consent") == "in")
    m, w = IN.money(state), V.S(state)
    L = ["🔬 <b>الجرد العميق</b>", _stamp(state), "", "<b>الجمهور</b>", f"✅ معروفين للبوت: <b>{len(ids):,}</b>", f"✅ في قايمة الرسايل: {len([u for u in state['subscribers'] if u > 0]):,}",
         f"{M['VERIFIED'] if stopped else M['ZERO']} وقّفوا الرسايل: {len(stopped)}", f"✅ نايمين: {len(sleep)}", f"✅ جداد في 7 أيام: {IN.joined(state, 7):,} · 30 يوم: {IN.joined(state, 30):,}", "", "<b>النشاط</b>"]
    L += [f"{M[lab]} {n}: <b>{x:,}</b>" + (f" <i>({note})</i>" if note else "") for n, x, lab, note in IN.activity(state)]
    L += ["", "<b>ميكا برو</b>", f"✅ دافعين شغالين: {CRM.members(state)['bot_paid']} · ببلاش: {CRM.members(state)['bot_free']} · خلصوا: {CRM.members(state)['bot_expired']}",
          f"✅ إيراد: {m['net']:,} ج من {m['n']} عملية (المنتجين)", f"{M['VERIFIED'] if m['waiting'] else M['ZERO']} تحت المراجعة: {m['waiting']} · {M['VERIFIED'] if m['rejected'] else M['ZERO']} مرفوض: {m['rejected']}",
          f"{M['VERIFIED'] if IN.checkouts(state) else M['ZERO']} اختاروا باقة وما كملوش: {len(IN.checkouts(state))} (/abandoned)", "", "<b>جروب واتساب</b>",
          (f"🟡 مسجلين وشغالين: {V.count(state, V.today())}" if w["mem"] else "⬜ الأعضاء الحاليين مش متسجلين. أي رقم تقريبي من بره السجل مش محسوب هنا") + " (/vip)", f"🟡 طلبوا لينك واتساب: {len({r['uid'] for r in w['req'].values()})}",
          "", "<b>الموافقة</b>", f"{M['VERIFIED'] if con else M['ZERO']} وافقوا على رسايل تسويقية: {con}", "", "<b>مطابقة الفلوس</b>", "، ".join(m["bad"]) or "✅ كل الحسابات متطابقة", "",
          "<b>البوت ما بيقدرش يعرف</b>", "⬜ مين شاف البوست في القناة · مين داس على لينك وما بدأش البوت · مين جوه جروب واتساب · نشاط أي حد قبل 27-12", "", f"<i>{KEY}</i>"]
    return "\n".join(L)


def abandoned(state: dict) -> str:
    rows = IN.checkouts(state)
    if not rows:
        return "🧾 مفيش حد اختار باقة ووقف."
    by = {k: [x for x in rows if x["kind"] == k] for k in IN.KINDS}
    L = [f"🧾 <b>اختاروا باقة وما بعتوش تحويل: {len(rows)}</b>", "149: " + str(sum(x["plan"] == "m1" for x in rows)) + " · 399: " + str(sum(x["plan"] == "m3" for x in rows)), ""]
    L += [f"• {IN.KINDS[k]}: {len(v)}" for k, v in by.items() if v] + [""]
    for x in rows[:25]:
        L.append(f"<b>{x['ref']}</b> · {PRO.PLANS[x['plan']]['name']} · {x['price']} ج{' (سعر قديم أو عرض)' if x['old_price'] else ''} · {x['at']}\n   {IN.KINDS[x['kind']]} · آخر ظهور: "
                 + ("مش مسجل" if x["idle"] is None else "النهارده" if x["idle"] == 0 else f"من {x['idle']} يوم") + (f" · دفع قبل كده {x['bought']}" if x["bought"] else "") + (f" · اترفض له {x['rejected']}" if x["rejected"] else "")
                 + (f" · {CRM.OBJ_AR[x['objection']]}" if x["objection"] in CRM.OBJ_AR else "") + f" · {'موافق' if x['consent'] else 'ما وافقش'} على رسايل\n   <code>/who {x['uid']}</code>")
    return "\n".join(L + ["", "<i>كل واحد هنا شخص مختلف، ومحدش فيهم بعت صورة بعدها (إرسال الصورة بيشيله من القايمة لوحده). سبب التوقف مش معروف غير لو كتبه. البوت ما بعتلهمش أي تذكير.</i>"])


def funnel(state: dict) -> str:
    j = IN.journey(state)
    L, prev = ["🔻 <b>رحلة ميكا برو</b>", ""], None
    for n, x, lab in j:
        L.append(f"{M[lab]} {n}: <b>{x:,}</b>" + (f" ({x / prev:.1%} من اللي قبلها)" if prev else ""))
        prev = x or None
    if (lk := [x for x in IN.leaks(state)[1:] if x[3] >= 5]):
        a = max(lk, key=lambda x: x[2] / x[3])
        L += ["", f"<b>أكبر فاقد:</b> بين «{a[0]}» و«{a[1]}»: {a[2]:,} من {a[3]:,}"]
    return "\n".join(L + ["", "رحلة جروب واتساب: /vipstats", "", f"<i>{KEY}\nالخطوات الـ 🟡 بدأت تتسجل كاملة من الإصدار ده، فالنسب قبلها أقل من الحقيقة.</i>"])


def conversion(state: dict) -> str:
    g, m = IN.cohorts(state), IN.money(state)
    chose = {str(p["uid"]) for p in PRO.S(state)["pay"].values()} | {x["uid"] for x in IN.checkouts(state) if x["kind"] != "admin"}
    paid = set(PRO.S(state)["paid"]) - IN._admins(state)
    act = len(g["active"]) + len(g["paid"]) + len(g["gift"]) + len(g["chose"])
    L = ["📐 <b>نسب التحويل لبرو</b>", "", f"دفعوا من كل المعروفين: {CRM.rate(len(paid), len(IN.known(state)))}", f"دفعوا من النشطين: {CRM.rate(len(g['paid']), act)}", f"بعتوا تحويل واتأكد من اللي اختاروا باقة: {CRM.rate(len(paid & chose), len(chose))}",
         "", "<b>متوسط الناس في كل مجموعة</b> (وسيط، ونص الناس)"]
    keys = list(IN.traits(state, "0"))
    for k, name in IN.GROUPS.items():
        if g[k]:
            t = [IN.traits(state, u) for u in g[k]]
            L.append(f"\n<b>{name}</b> ({len(g[k])})")
            L += [f"• {x}: {s}" for x in keys if (s := IN.spread([r[x] for r in t])) != "مش مسجل"]
    return "\n".join(L + ["", f"<i>وصف بس. عدد الدافعين {m['payers']}، وده قليل قوي على أي استنتاج، والفرق مش معناه سبب.</i>"])


def products(state: dict) -> str:
    v, tier = CRM.S(state)["cfg"]["private"], {"free": "🆓", "pro": "👑", "gift": "🎁"}
    since, L = IN.use_since(state), ["📦 <b>المنتجات</b>", "", "<b>البوت المجاني وميكا برو</b>  (المجاني ← برو)"]
    L += [f"{tier[t]} <b>{n}</b>: {gives}. {lim}" for n, t, gives, lim in IN.FEATURES.values()]
    m1, m3 = PRO.PLANS["m1"], PRO.PLANS["m3"]
    L += ["", f"👑 برو {m1['price']} ج / {m1['days']} يوم أو {m3['price']} ج / {m3['days']} يوم: نفس الأدوات، والفرق المدة ({m3['price'] / m3['days'] * 30:.0f} ج في الشهر).",
          f"💚 جروب واتساب {v['price']} ج / {v['days']} يوم: منتج تاني مع الإدارة. " + (f"بياخد: {escape(v['what'])}" if v["what"] else "⬜ اللي بياخده المشترك لسه ما اتكتبش عندي: <code>/private 535 30 الوصف</code>")]
    f: dict[str, int] = {}
    for u in state.get("users", {}).values():
        for k in u.get("f", {}):
            f[k] = f.get(k, 0) + 1
    top = sorted(((k, n) for k, n in f.items() if k in IN.FEATURES), key=lambda x: -x[1])[:10]
    return "\n".join(L + ["", "<b>الأكثر استخدامًا</b> " + (f"(ناس مختلفين، من {since})" if since else "⬜ لسه بيبدأ يتسجل")] + [f"• {IN.FEATURES[k][0]}: {n}" for k, n in top] + ([] if top or not since else ["لسه محدش استخدم أداة من ساعتها"]))


def retention(state: dict) -> str:
    rows = sorted(((IN.retention(state, u), u) for u in PRO.pro_ids(state) if str(u) not in IN._admins(state)), key=lambda r: -r[0][0])
    L = ["🫂 <b>خطر عدم التجديد في برو</b>", ""]
    for (risk, why, miss), u in rows[:20]:
        L.append(f"• {risk} · {_who(state, u)} · لحد {CRM._until(state, u)}\n   " + ("، ".join(f"{w} (+{n})" for w, n in why) or "مفيش علامة خطر"))
    miss = {x for (r, y, ms), u in rows for x in ms}
    return "\n".join((L if rows else L + ["مفيش مشتركين."]) + ([f"\nناقص في الحساب: {'، '.join(miss)}"] if miss else []) + ["", "<i>جمع علامات مكتوبة قدامك، مش توقع. جروب واتساب: /viprenewals</i>"])


def insights(state: dict) -> str:
    L = ["🧠 <b>إيه اللي يتصلح الأول</b>", ""]
    for i, x in enumerate(IN.problems(state)[:6], 1):
        L.append(f"{i}. <b>{x['what']}</b>\n   البيانات: {x['data']}\n   الاقتراح: {x['fix']}\n   القياس: {x['how']}\n   الترتيب {x['rice']:.0f} = {x['reach']} شخص × أثر {x['i']} × ثقة {x['c']}/3 ÷ مجهود {x['e']}")
    h, d = IN.hours(state)
    top = sorted(h.items(), key=lambda x: -x[1])[:3]
    L += ["", "<b>أكتر ساعات الناس بتكتب فيها:</b> " + (("، ".join(f"{a}:00 ({n})" for a, n in top) + f" · من {d} يوم") if top else "⬜ لسه بيتسجل") + ("" if d >= 7 else " · أقل من أسبوع، ما تبنيش عليه")]
    return "\n".join(L + ["", "<i>العدد من السجلات. الأثر والثقة والمجهود تقدير من 1 لـ 3 مكتوب في الكود، مش قياس.</i>"])


def segments(state: dict) -> str:
    n = IN.segment_counts(state)
    return "\n".join(["🧩 <b>تقسيم العملاء</b> (كل شخص في مجموعة واحدة)", ""] + [f"{k} · {IN.SEG[k]}: <b>{x:,}</b>" for k, x in sorted(n.items()) if x] + ["", f"الإجمالي: {sum(n.values()):,}", "", "<i>الترتيب: الشكاوى والدفع الأول، وبعدها رغبة العميل، وبعدها البيع. الأسئلة القديمة (14 يوم) مش بتحسب حد مهتم.</i>"])


def queue(state: dict, title: str, upto: int) -> str:
    rows, L, last = IN.ranked(state, upto), [title, ""], 0
    for i, (u, pr, sc) in enumerate(rows[:20], 1):
        if pr != last:
            L.append(f"<b>{pr}. {IN.PRI[pr]}</b>")
            last = pr
        act, why = IN.next_action(state, u)
        rec = IN.recommend(state, u)
        p = CRM.lead(state, u, make=False) or {"ev": []}
        L.append(f"• {_who(state, u)} · نقاط {sc} · ثقة {IN.confidence(p)}%\n   {act} ({why})" + (f" · الأنسب: {rec[0]}" if pr > 1 else ""))
    if not rows:
        L.append("مفيش حد مستني حاجة.")
    return "\n".join(L + ([f"\nوكمان {len(rows) - 20}"] if len(rows) > 20 else []) + ["", "<i>المجموعة من كلامه الصريح، والنقاط بترتب جواها بس. النقاط مش احتمال شراء.</i>"])


def consents(state: dict) -> str:
    leads = CRM.S(state)["leads"]
    L = ["🔔 <b>الموافقات</b>", ""] + [f"• {n}: {sum(CRM.agreed(state, u, k) for u in leads)}" for k, n in CRM.CATS.items()]
    return "\n".join(L + [f"\nرفضوا أو وقّفوا: {sum(p.get('consent') == 'out' or bool(p.get('asked_no')) for p in leads.values())}", f"ما اتسألوش: {len(IN.known(state)) - sum(p.get('consent') is not None or bool(p.get('asked_no')) for p in leads.values()):,}",
                          "", "<i>الدوس على ابدأ أو دخول القناة مش موافقة. الموافقة بزرار بس، ومتسجل وقتها ومصدرها ونصها.</i>"])


def revenue_more(state: dict) -> str:
    m = IN.money(state)
    if not m["n"]:
        return ""
    day = list(m["day"].items())[-7:]
    return ("\n\n<b>بالتفصيل (المنتجين)</b>\n" + "\n".join(f"• بسعر {k} ج: {n} عملية = {t:,} ج" for k, (n, t) in m["price"].items())
            + f"\nأول مرة {m['first']} · تجديد {m['renew']} · بسعر عرض {m['promo']}\nمتوسط العملية {m['avg']:.0f} ج · لكل دافع {m['per_payer'] or 0:.0f} ج · لكل عضو معروف {m['per_user'] or 0:.2f} ج\n<b>آخر أيام فيها بيع:</b> " + " · ".join(f"{d[5:]}: {t:,}" for d, (n, t) in day)
            + "\n<b>المصدر:</b> " + " · ".join(f"{k}: {t:,}" for k, (n, t) in m["src"].items()) + ("\n⚠️ " + "، ".join(m["bad"]) if m["bad"] else ""))


# ---------- dashboard inside Telegram ----------

TABS = [("🏠 الملخص", "home"), ("💚 واتساب", "vip"), ("👑 برو", "pro"), ("💰 الفلوس", "money"), ("🔻 الرحلة", "funnel"), ("🧩 التقسيم", "seg"), ("🛟 الشغل", "work"), ("📣 الحملات", "camp"), ("✅ المطابقة", "check")]


def dashboard(state: dict, tab: str, per: str) -> tuple[str, list[list[tuple[str, str]]]]:
    per = per if per in PERIODS else "1"
    name, days = PERIODS[per]
    if tab == "vip":
        x = V.stats(state, min(days, 400))
        body = f"💚 <b>جروب واتساب · {name}</b>\n\nشغالين مسجلين: <b>{x['active']:,}</b> من {V.TARGET:,}\nجديد {x['new']} · تجديد {x['renew']} · خلص {x['expired']} · خرج {x['left']} · صافي {x['net']:+}\nطلبوا اللينك {x['links']} · استفسار متأكد {x['asked']}\nإيراد متأكد: <b>{x['gross'] - x['back']:,} ج</b>\n\n{V._base(state)}"
    elif tab == "money":
        p = CRM.products(state, days)
        body = f"💰 <b>الفلوس · {name}</b>\n\n" + "\n".join(f"<b>{n}</b>: {p[k]['net']:,} ج · {p[k]['new']} جديد · {p[k]['renewal']} تجديد" for k, n in CRM.PRODUCTS.items()) + revenue_more(state)
    elif tab == "pro":
        a, n = CRM.members(state), CRM.numbers(state, days)
        body = f"👑 <b>ميكا برو · {name}</b>\n\nدافعين شغالين {a['bot_paid']} · ببلاش {a['bot_free']} · خلصوا {a['bot_expired']}\nسألوا عن الاشتراك: {n['qualified']} · عن السعر: {n['price']} · عن الدفع: {n['pay_how']}\nاختاروا وما كملوش (دلوقتي): {len(IN.checkouts(state))}"
    elif tab == "check":
        body = "✅ <b>المطابقة</b>\n\n" + ("\n".join("⚠️ " + x for x in IN.money(state)["bad"]) or "كل الحسابات متطابقة.") + f"\n\n{_stamp(state)}"
    elif tab in ("funnel", "seg", "work", "camp"):
        body = {"funnel": lambda: funnel(state), "seg": lambda: segments(state), "work": lambda: queue(state, "🛟 <b>الشغل بالترتيب</b>", 4), "camp": lambda: "📣 <b>نتايج الحملات</b>\n\n" + CP.results(state)}[tab]()
    else:
        tab = "home"
        x, n, a = V.stats(state, min(days, 400)), CRM.numbers(state, days), IN.activity(state)
        body = (f"🖥 <b>لوحة ميكافيلي · {name}</b>\n{_stamp(state)}\n\n👥 معروفين {len(IN.known(state)):,} · نشطين 24 ساعة {a[0][1]:,}{' 🟡' if a[0][2] == 'PARTIAL' else ''}\n💚 واتساب: {x['active']:,} مسجل · {x['new']} جديد · {x['links']} طلب لينك\n"
                f"👑 برو: {CRM.members(state)['bot_paid']} دافع · {n['new_paid']} جديد\n💬 سألوا عن الاشتراك: {n['qualified']}\n🛟 مستنيين رد أو دفع: {sum(r[1] == 1 for r in IN.ranked(state, 1))}")
    rows = [[(("• " if t == tab else "") + n, f"cp:d:{t}:{per}") for n, t in TABS[i:i + 3]] for i in range(0, 9, 3)]
    if tab not in ("funnel", "seg", "work", "camp", "check"):
        rows.append([(("• " if k == per else "") + v[0], f"cp:d:{tab}:{k}") for k, v in PERIODS.items()])
    body = body if len(body) < 3900 else body[:body.rfind("\n", 0, 3850)] + "\n…"
    return body, rows + [[("🔄 تحديث", f"cp:d:{tab}:{per}"), ("📤 ملف مجمع", "cp:csv")]]


def aggregate_csv(state: dict) -> bytes:
    b = io.StringIO()
    w = csv.writer(b)
    w.writerow(["period", "product", "sales", "new", "renewals", "gross", "refunded", "net"])
    for k, (_, d) in PERIODS.items():
        for prod, x in CRM.products(state, d).items():
            w.writerow([k, {"bot": "mika_pro", "private": "whatsapp_group"}[prod], x["n"], x["new"], x["renewal"], x["gross"], x["refunded"], x["net"]])
    w.writerow([])
    w.writerow(["segment", "people"])
    for k, n in IN.segment_counts(state).items():
        w.writerow([k, n])
    w.writerow([])
    w.writerow(["whatsapp_step", "people"])
    for (k, _), (_, n, _) in zip(V.STAGES, V.funnel(state)):
        w.writerow([k, n])
    return b.getvalue().encode("utf-8-sig")


# ---------- the daily report ----------

def daily(state: dict, now: datetime | None = None) -> list[str]:
    now = now or datetime.now(timezone.utc)
    d, w, x = CRM.numbers(state, 1, 0, now), CRM.numbers(state, 7, 0, now), V.stats(state, 1, now)
    p, act, m = CRM.products(state, 1, 0, now), IN.activity(state, now), CRM.members(state, now)
    top, prob, ck = next(iter(w["objections"].items()), None), IN.problems(state), [c for c in IN.checkouts(state, now) if c["hours"] is not None and c["hours"] < 24]
    rk = IN.ranked(state, 5, now)
    codes = {c: CP.funnel(state, c)["starts"] for c in CRM.S(state)["starts"]}
    unsolved = sum(e.get("n", 1) for e in state.get("unknown", []))
    c = CRM.S(state)["cfg"]
    nxt = next(((k, i) for k in ("VIP", "PRO") for i in CP.DAYS[k] if not CP.blocked(state, k, i) and not any(f"{k}_{i}_{v}" in CRM.S(state)["camp"] for v in "AB")), None)
    one = "\n".join(["📋 <b>تقرير ميكافيلي اليومي</b>", _stamp(state), "", "<b>👥 الجمهور الحقيقي</b>", f"معروفين {len(IN.known(state)):,} · جداد النهارده {IN.joined(state, 1, now)} · نشطين في 24 ساعة {act[0][1]:,}{' 🟡' if act[0][2] == 'PARTIAL' else ''} · وقّفوا الرسايل {len(state.get('stopped', []))}",
                     "", "<b>💚 جروب واتساب (الأساسي)</b>", f"شغالين مسجلين {x['active']:,} من {V.TARGET:,} · صافي النهارده {x['net']:+}\nجديد {x['new']} · تجديد {x['renew']} · خلص {x['expired']} · إيراد {x['gross'] - x['back']:,} ج\nطلبوا اللينك {x['links']} · استفسار متأكد {x['asked']} · بيخلصوا في 7 أيام {len(V.due(state, 7, now))}",
                     "", "<b>👑 ميكا برو</b>", f"دافعين {m['bot_paid']} · ببلاش {m['bot_free']}\nجديد {p['bot']['new']} · تجديد {p['bot']['renewal']} · إيراد {p['bot']['net']:,} ج",
                     "", "<b>💬 اهتمام النهارده</b>", f"سألوا عن الاشتراك {d['qualified']} · السعر {d['price']} · الدفع {d['pay_how']} · تجربة {d['trial']}\nاختاروا باقة برو ووقفوا في 24 ساعة: {len(ck)}",
                     "", f"<b>🧱 أكبر اعتراض (7 أيام):</b> {CRM.OBJ_AR[top[0]] + f' ({top[1]})' if top else 'لسه مفيش'}"])
    two = "\n".join(["🎯 <b>شغل بكرة</b>", "", f"مشاكل دفع أو تفعيل أو شكاوى: <b>{sum(r[1] == 1 for r in rk)}</b> (/support)", f"سألوا يدفعوا إزاي: <b>{sum(r[1] == 2 for r in rk)}</b> · عاوزين يشتركوا: {sum(r[1] == 3 for r in rk)} (/today)", "", "<b>📣 الحملات</b>",
                     ("\n".join(f"{a}: {n} دخلوا البوت" for a, n in sorted(codes.items(), key=lambda t: -t[1])[:6]) or "لسه مفيش حد دخل من لينك حملة"), f"النشر: واتساب {'مفتوح' if c['vip_campaign'] and not c['paused'] else 'مقفول'} · برو {'مفتوح' if c['pro_campaign'] and not c['paused'] else 'مقفول'}",
                     "", "<b>🔧 أول حاجة تتصلح</b>", (f"{prob[0]['what']}: {prob[0]['fix']}" if prob else "مفيش مشكلة ظاهرة في السجلات"), "", f"<b>❔ أسئلة ما اتفهمتش:</b> {unsolved} (/unknown)", "<b>✅ المطابقة:</b> " + ("، ".join(IN.money(state)["bad"]) or "سليمة"),
                     "", "<b>📝 البوست المقترح</b>", (f"{CP.CAMP[nxt[0]]}، يوم {nxt[1]}: {CP.DAYS[nxt[0]][nxt[1]]['name']} · <code>/preview {nxt[0].lower()} {nxt[1]}</code>" if nxt else "خلصت المسودات")])
    return [one, two]


def text(state: dict, cmd: str, arg: str = "") -> str | None:
    if cmd == "/revenue":
        from . import crm_admin as CA
        return CA.text(state, cmd, arg) + revenue_more(state)
    if cmd == "/today":
        return queue(state, "📌 <b>شغل النهارده بالترتيب</b>", 4)
    if cmd == "/hot":
        t = queue(state, "🔥 <b>المهتمين بالاشتراك</b>", 5)
        return t
    if cmd == "/daily":
        return "\n\n".join(daily(state))
    return {"/deepaudit": audit, "/abandoned": abandoned, "/conversion": conversion, "/funnel": funnel, "/products": products, "/retention": retention, "/insights": insights, "/consents": consents, "/segments": segments}.get(cmd, lambda s: None)(state)


HELP = ("\n\n<b>التحليل:</b> /deepaudit الجرد · /abandoned اللي وقفوا قبل الدفع · /funnel الرحلة · /conversion النسب · /products المنتجات · /retention خطر عدم التجديد · /insights يتصلح إيه · /consents الموافقات · /daily التقرير دلوقتي\n"
        "<b>جروب واتساب:</b> /vip و/viphelp\n<b>التشغيل:</b> <code>/vip_campaign_on</code> و<code>/pro_campaign_on</code> و<code>/followup_on</code> و<code>/promo_on</code> (أو _off) · /emergency_stop · /rollback · /report_time")
