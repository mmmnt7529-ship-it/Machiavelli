# text -> outline contours (HarfBuzz shaping) for 3D extrusion
import sys,json,uharfbuzz as hb,glob
from fontTools.ttLib import TTFont
def load(f):
    t=TTFont(f);t.flavor=None;o='./_'+f.split('/')[-1]+'.ttf';t.save(o);return hb.Font(hb.Face(hb.Blob.from_file_path(o)))
F='node_modules/@fontsource/'
fonts={'ax':load(F+'alexandria/files/alexandria-latin-900-normal.woff2'),'axa':load(F+'alexandria/files/alexandria-arabic-900-normal.woff2'),'lz':load(F+'lalezar/files/lalezar-arabic-400-normal.woff2')}
tw={k:(f.get_nominal_glyph(0x640) or -1) for k,f in fonts.items()}
def shape(fk,s):
    f=fonts[fk];b=hb.Buffer();b.add_str(s);b.guess_segment_properties();hb.shape(f,b);x=0;u=f.face.upem;cmds=[]
    for i,p in zip(b.glyph_infos,b.glyph_positions):
        assert i.codepoint,(s,'missing glyph')
        cur=[]
        d=hb.DrawFuncs();ox,oy=x+p.x_offset,p.y_offset;S=lambda a,b:(round((a+ox)/u,4),round((b+oy)/u,4))
        d.set_move_to_func(lambda a,b,c:cur.append(['M',*S(a,b)]));d.set_line_to_func(lambda a,b,c:cur.append(['L',*S(a,b)]))
        d.set_quadratic_to_func(lambda a,b,c,e,g:cur.append(['Q',*S(a,b),*S(c,e)]));d.set_cubic_to_func(lambda a,b,c,e,g,h,k:cur.append(['C',*S(a,b),*S(c,e),*S(g,h)]));d.set_close_path_func(lambda c:None)
        f.draw_glyph(i.codepoint,d);cmds.append({'t':int(i.codepoint==tw[fk]),'x':round(x/u,4),'a':round(p.x_advance/u,4),'c':cur});x+=p.x_advance
    return {'w':x/u,'g':cmds}
T=[('ax',c) for c in '0123456789%+-.,']+[('lz',c) for c in ['؟','ميكافيلي']]
KS=['مــيــكــا','ميـكـا','فيـن؟','المضاربـة','العالـم','مكتب المستثمـر','قـارن','الأكثـر سؤالًا','الأخبـار','نبّهنـي','ميكـا برو','السعر العـادل','الـرادار','مجـانًا','السهـم ليه سعـر','والشركـة ليها حكايـة','جـرّب ميكـا','تستثمـر؟','نفس القـرار؟','اكتـب اسم السهـم','ابـدأ','الشركـة؟','حلّـل','رادار المضاربـة','اختفـى؟','وعـدت؟','أنهـي عـرض؟','أربـع شركـات','الأسـواق','المستثمـر','فلـوس أقـل','اكتـب اسمهـا','كام شهـر؟','بتكسـب كـام؟','مديونـيات','السهـم','الأسـواق العالميـة','بعـت الصبـح؟','عنـك','حمـرا','مليـار','اتمسحـوا','أهـرب؟','أستنّـى؟','مش باينـة','نص ساعـة','مافيش زحمـة','رجـع','لسه حمـرا؟','بيـداري','حـالا','التجـاري','الدولـي','أربعـة مليـار','راحت فيـن؟','مصر للفنـادق','رايـة','رقميـن','القـاع','القمـة','أنهـي؟','بصراحـة','بعـت؟','مسكـت؟','اشتريـت؟','على القفـل','كل يـوم','واحـدة','خمّـن مين؟','جهينـة','جي بي كورب','إيديتـا','فـوري','المصرية','للاتصـالات','حتى وإنت نايـم','المنتـج','السهـم','بتدفع لمـين؟','الحلقـة الجاية','ميكـافيلي','مكانـك سـر','التلـت','ولا جنيـه','حصـل بجد','أحمـر','التلـت طار','استنّـى','خسـارة','هديـة','ببـلاش','تلتميـة','نزل ليـه؟','هي هي','اتقطعـت','صغـرت','زي ما هـو','مابيخدعكـش','بيختبـرك','فاهـم','مخضـوض','سؤال واحـد','وقـع؟','ولا اتقسـم؟','احفـظ السؤال','هتحتاجـه','وندمـت؟','اكتب اسمـه','زرار البيـع','قلبـك وقع','الصبـح','بيـع','مش فاهـم','ورجـع','العالميـة','وراه علـى طول','طالعيـن','نازليـن','القلعـة','وخسـر','واحـد في الألف','مع ميـن؟','جلسـة النهارده','طـار','ألحقـه','النهـارده','وقـع','في القمـة','روبكـس','اتبدلـت','محـدش يعرف','جريـت وراه','مش هنـا','شـراء','الهـادي','عشـرة آلاف']
T+=[('lz',k) for k in KS]
json.dump({k+':'+t:shape(k,t) for k,t in T},open('shapes.json','w'),ensure_ascii=False);print('ok')
