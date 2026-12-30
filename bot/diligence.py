"""Admin-only read-only annual comparisons and disclosure reconciliation."""
import asyncio
import re
from datetime import date
from decimal import Decimal as D, InvalidOperation
from html import escape
from urllib.parse import urlsplit
from concurrent.futures import ThreadPoolExecutor
from .deal_review import fmt as f
from .investor_desk import parse

POOL=ThreadPoolExecutor(max_workers=2,thread_name_prefix="annual")
MENU=[[("📊 قوائم سنوية","iv:audit:annual"),("🧮 جودة الربح","iv:audit:adjust")],
      [("👥 الملكية","iv:audit:owner"),("🎯 وعد الإدارة","iv:audit:target")],
      [("📑 إيديتا • مراجعة","iv:efid:debt"),("📈 نمو البيزنس","iv:grow:home")]]
GUIDES={
"home":"اختار فحص. المقارنات لنشاط تشغيلي متشابه. راجع القوائم الأصلية قبل الاعتماد على أي نتيجة.",
"annual":"<code>/inspect annual EFID JUFO</code>\nرمز مصري واحد أو اتنين. لحد أربع سنوات مشتركة حسب التوفر. راجع توافق القطاع والتجميع.",
"owner":"<code>/inspect owner EFID H1 2025-12-31 100 1000 2026-09-30 100 1100 URL1 URL2</code>\nرمز الشركة وكود لنفس المساهم، ثم تاريخ وعدد أسهمه وإجمالي أسهم الشركة مرتين ورابطَي الإفصاح. وحّد أثر التجزئة ونوع الأسهم الأول.",
"adjust":"<code>/inspect adjust EFID 2025-12-31 500 180 30 URL1</code>\nالربح المعلن ثم مكاسب ومصاريف غير متكررة موجبة بعد الضريبة بنفس الوحدة مع رابط الدليل.",
"target":"""<code>/inspect target EFID sales 2025-01-01 2025-12-31 100 2026-02-01 90 URL1 URL2</code>\nرمز ومؤشر، تاريخ الإعلان، نهاية الفترة، المستهدف، تاريخ نشر نتيجة نفس الفترة، الفعلي، رابطا المصدر. استخدم نفس الوحدة والنطاق.\n\n<b>حالة منشورة • 25 نوفمبر 2026</b>\nإيديتا أعلنت استهداف زيادة طاقة العراق لأكثر من الضعف خلال سنتين. راجع الطاقة المركبة وخط الأساس بحلول نوفمبر 2028. زيادة المبيعات وحدها لا تثبت التنفيذ.\n<a href="https://edita.com.eg/edita-and-ifc-partner-to-expand-local-manufacturing-support-economic-diversification-and-create-jobs-in-iraq/">إعلان الشركة</a>"""}
def panel(key):
    return "<b>فحص الشركات</b>\n"+GUIDES[key]+"\n\nأرقام الأوامر افتراضية. استبدل URL بروابط عامة من غير مفاتيح.",MENU

def rows(income,cash):
    def field(frame,label,col):
        try:
            num=D(str(frame.loc[label,col]))
            return num if num.is_finite() else None
        except (KeyError,InvalidOperation,AttributeError,TypeError):
            return None
    out={}
    for col in income.columns:
        end=col.date().isoformat()
        if end in out:
            raise ValueError
        out[end]=(field(income,"Total Revenue",col),field(income,"Net Income",col),
                  field(cash,"Operating Cash Flow",col),field(income,"Total Unusual Items",col))
    return out

def fetch(symbol):
    import yfinance as yf
    ticker=yf.Ticker(symbol+".CA")
    return rows(ticker.get_income_stmt(freq="yearly",pretty=True),ticker.get_cash_flow(freq="yearly",pretty=True))

def compare(data):
    empty=[s for s,d in data.items() if not any(x is not None for r in d.values() for x in r)]
    if empty:
        return "المصدر رجّع قوائم فاضية لـ"+" و".join(empty)+". ما عملتش مقارنة."
    periods=sorted(set.intersection(*(set(d) for d in data.values())),reverse=True)[:4]
    if not periods:
        return "مفيش فترات متطابقة متاحة. ما عملتش مقارنة."
    lines=["<b>فحص سنوي • مصدر واحد غير مؤكد</b>","Yahoo Finance • — يعني بيانات ناقصة أو نسبة غير متاحة. كل النسب من الإيراد."]
    for end in periods:
        lines.append("\n<b>"+end+"</b>")
        margins=[]
        for code,d in data.items():
            sales,net,cfo,odd=d[end]
            def ratio(x):
                return f(100*x/sales)+"٪" if sales and sales>0 and x is not None else "—"
            margins.append(100*net/sales if sales and sales>0 and net is not None else None)
            lines.append(f"{code} • صافي {ratio(net)} • نقد التشغيل {ratio(cfo)} • بنود غير معتادة {ratio(odd)}")
            if net is not None and net>0 and cfo is not None and cfo<net:
                lines.append("نقد التشغيل أقل من الربح. راجع التحصيل والمخزون والموردين.")
            if odd is not None and odd>0:
                lines.append("راجع البند الموجب والضريبة والتكرار قبل تعديل الربح.")
        if len(margins)==2 and None not in margins:
            lines.append("هامش الأول ناقص التاني "+f(margins[0]-margins[1])+" نقطة.")
    lines.extend(f'<a href="https://finance.yahoo.com/quote/{s}.CA/financials/">{s} • القوائم</a>' for s in data)
    return "\n".join(lines)

class SameSource(ValueError):
    """The same document given as two proofs."""

def evidence(parts):
    mode,symbol,*a=parts
    count=1 if mode=="adjust" else 2
    urls=a[-count:]
    if len(urls)!=count or any(len(x)>380 or not x.startswith("https://") or not urlsplit(x).hostname
            or urlsplit(x).username or "?" in x for x in urls):
        raise ValueError
    where=[(u.hostname.removeprefix("www."),443 if u.port is None else u.port,u.path.rstrip("/")) for u in map(urlsplit,urls)]
    pages=[urlsplit(x).fragment for x in urls]
    one=count==2 and where[0]==where[1]
    if one and (pages[0]==pages[1] or not all(pages)):
        raise SameSource
    nums=a[:-count]
    if mode=="owner":
        name,d1,n1,t1,d2,n2,t2=nums
        if not date.fromisoformat(d1)<date.fromisoformat(d2):
            raise ValueError
        n,t,m,u=parse(" ".join([n1,t1,n2,t2]),4)
        if not (0<=n<=t and 0<=m<=u and t and u) or any(x!=int(x) for x in [n,t,m,u]):
            raise ValueError
        body=(f"{escape(name)} • {d1} إلى {d2}\nالحصة من {f(n*100/t)}٪ إلى {f(m*100/u)}٪.\n"
              f"أثر تغيّر إجمالي الأسهم أولًا {f(n*100/u-n*100/t)} نقطة، وأثر تغيّر العدد المملوك {f((m-n)*100/u)} نقطة. التغير وحده لا يثبت عملية بيع أو شراء.")
    elif mode=="target":
        metric,start,due,goal,pub,actual=nums
        if not date.fromisoformat(start)<=date.fromisoformat(due)<=date.fromisoformat(pub):
            raise ValueError
        g,r=parse(goal+" "+actual,2)
        body=(f"{escape(metric)} • إعلان {start} عن فترة تنتهي {due} • نشر النتيجة {pub}\n"
              f"الهدف {f(g)} والفعلي {f(r)}، الفرق {f(r-g)} بنفس الوحدة. راجع أي تعديل للهدف واتجاه المؤشر.")
    else:
        period,net,gain,expense=nums
        date.fromisoformat(period)
        n,g,e=parse(" ".join([net,gain,expense]),3)
        if min(g,e)<0:
            raise ValueError
        body=f"{period} • معلن {f(n)} • تقدير بعد طرح المكاسب وإضافة المصروفات {f(n-g+e)}.\nأثر البنود على الربح {f(g-e)}. التصنيف من المستخدم."
    if one:
        body+="\nالرابطين صفحتين في نفس المستند، يعني مصدر واحد."
    return symbol+" • مدخلات غير متحقق منها، والروابط ما اتفتحتش\n"+body+"\n"+" | ".join(
        f'<a href="{escape(x)}">دليل {i+1}</a>' for i,x in enumerate(urls))

async def inspect(arg):
    parts=arg.split()
    if not parts or parts[0] not in GUIDES or len(parts)==1:
        return panel(parts[0] if parts and parts[0] in GUIDES else "home")
    mode=parts[0]
    if mode=="annual":
        codes=[s.upper() for s in parts[1:]]
        if len(codes)>2 or len(set(codes))!=len(codes) or not all(re.fullmatch("[A-Z0-9]{2,10}",s) for s in codes):
            return panel(mode)
        try:
            loop=asyncio.get_running_loop()
            results=await asyncio.wait_for(asyncio.gather(*(loop.run_in_executor(POOL,fetch,s) for s in codes)),15)
            return compare(dict(zip(codes,results))),MENU
        except Exception:
            return "تعذّر تحميل القوائم السنوية. راجع الرمز والمصدر. لم تُستخدم أرقام بديلة.",MENU
    if mode=="home" or not re.fullmatch("[A-Z0-9]{2,10}",parts[1]) or len(arg)>1100:
        return panel(mode)
    try:
        return evidence(parts),MENU
    except SameSource:
        return "الرابطين لنفس المستند. حط رابط الإفصاح التاني، أو ضيف رقم الصفحة لكل واحد زي #page=4 لو الرقمين في نفس التقرير.",MENU
    except (ValueError,IndexError):
        return "راجع ترتيب القيم والتواريخ وروابط الإفصاحات.\n"+GUIDES[mode],MENU
