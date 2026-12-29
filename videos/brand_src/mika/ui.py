# collects the real bot texts into ui/items.json (html + button rows); build_ui.js turns them into PNG
import json,sys,re,os
sys.path.insert(0,'../desk')
from bot import investor_desk as D
o=json.load(open('../tg/out.json'));o2={}
for f in('../tg/out2.json','../tg/out3.json','../tg/out4.json'):
    if os.path.exists(f):o2.update(json.load(open(f)))
it={}
def bot(k,m,photo=None,cut=None,**kw):
    t=m.get('text') or '';b=m.get('kb')or[]
    if cut:t=cut(t)
    it[k]=dict(kind='in',html=t,kb=b,photo=photo,**kw)
def usr(k,t):it[k]=dict(kind='out',html=t,kb=[])
S=o['start'];bot('start',S[0],'../tg/photo0_0.png')
bot('menu',o['menu'][0])
bot('chart',o['stock'][0],'../tg/photo2_0.png');bot('stock',o['stock'][1]);bot('fund',o['fund_free'][0]);bot('fundpro',o['fund_pro'][0])
bot('cmphelp',o['cmp_help'][0]);bot('cmp2',o['cmp2'][0]);bot('spec',o['spec'][0]);bot('news',(o2.get('news')or o['news'])[0]);bot('world',o['/world'][0]);bot('btc',o['/btc'][0]);bot('pro',o['pro'][0])
if 'cmp4b' in o2:bot('cmp4',o2['cmp4b'][0])
else:bot('cmp4',o['cmp4'][0])
if 'alert' in o2:bot('alert',o2['alert'][0])
if 'fired' in o2:bot('fired',o2['fired'][0])
if 'trend' in o2:bot('trend',o2['trend'][0])
if 'q' in o2:bot('q',o2['q'][0])
if 'fair_free' in o2:bot('fair',o2['fair_free'][0])
for k in('desk','cash','deal','plan','terms'):
    for v in('base','alt'):
        if k=='desk' and v=='alt':continue
        t,b=D.callback(f'iv:{k}:{v}');ls=t.split('\n');ls[0]='<b>'+ls[0]+'</b>'
        it[k+'_'+v]=dict(kind='in',html='\n'.join(ls),kb=[[x[0] for x in r]for r in b])
usr('u_start','/start');usr('u_tmgh','طلعت مصطفى');usr('u_cmp2','قارن طلعت مصطفى و بالم هيلز');usr('u_cmp4',o2.get('cmp4_q','قارن TMGH PHDC MASR HELI'));usr('u_world','/world');usr('u_alert','نبهني لو طلعت مصطفى وصل 90')
from importlib import util
rows=[('COMI','التجاري الدولي',5),('TMGH','طلعت مصطفى القابضة',4),('ETEL','المصرية للاتصالات',3),('SWDY','السويدي إليكتريك',2)]
json.dump(it,open('ui/items.json','w'),ensure_ascii=False,indent=1);print(len(it),list(it))
