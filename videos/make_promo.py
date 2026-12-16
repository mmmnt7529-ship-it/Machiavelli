import asyncio, subprocess, sys, os
import certifi; certifi.where=lambda:'/root/.ccr/ca-bundle.crt'
import edge_tts
from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
R='/home/user/Machiavelli/'
FB=R+'bot/fbassets/Cairo-Black.ttf'; FM=R+'bot/fbassets/Cairo-Bold.ttf'
W,H=1080,1920; GOLD=(232,184,74); BG1=(10,18,36); BG2=(22,40,72); WHITE=(245,245,245); GREY=(170,180,200)
S=[ # (spoken, caption, card_title, card_body)
("بُص… أي حد بيتابع البورصة، عارف الحكاية دي.","أي حد بيتابع البورصة\nعارف الحكاية دي",None,None),
("الصبح تفتح مواقع كتير، تقارن الأسعار، وتحسب بإيدك… والوقت يضيع، قبل ما الجلسة تبدأ.","مواقع كتير\nوحسابات بإيدك\nوالوقت بيضيع",None,None),
("عشان كده عملنا ميكا… بوت على تليجرام، بيجهّزهالك.","عشان كده عملنا\nميكا","بوت على تليجرام","بيجهّزهالك بدل ما تدوّر"),
("الساعة عشرة إلا ربع، ملخص الجلسة اللي فاتت، ومستويات النهارده.","قبل الجلسة","09:45  ملخص الصبح","إقفال امبارح + مستويات النهارده"),
("وقت الجلسة، يقولك السوق هادي، ولا فيه ضغط بيع.","وقت الجلسة","حالة السوق","هادي؟ حذر؟ ضغط بيع؟"),
("سهم طلع أو نزل جامد؟ يوصلك تنبيه في الجروب على طول.","سهم اتحرك جامد؟","تنبيه حركة","طلوع أو نزول كبير.. ساعتها"),
("عايز تسأل عن سهم؟ اكتب اسمه بس، حتى لو بالعربي.","عايز تسأل عن سهم؟","اكتب اسمه بس","بالعربي أو بالإنجليزي"),
("وبعد الإقفال، ملخص بالأرقام الرسمية، وسجلّه كامل… اللي صاب، واللي خاب.","بعد الإقفال","ملخص + السجل كامل","اللي صاب واللي خاب"),
("وكل رقم بيتراجع من مصدرين، قبل ما يتبعت.","كل رقم","مصدرين","لو مش متأكد.. مبيبعتش"),
("ميكا مش بيقولك اشتري أو بيع… هو بيوفّرلك وقتك، والقرار قرارك.","مش توصية\nبيوفّرلك وقتك\nوالقرار قرارك",None,None),
("ادخل على البوت، دوس ستارت… وجرّب بنفسك.",None,None,None),
]
def bg():
    im=Image.new('RGB',(W,H),BG1); d=ImageDraw.Draw(im)
    for y in range(H):
        t=y/H; d.line([(0,y),(W,y)],fill=tuple(int(BG1[i]+(BG2[i]-BG1[i])*t) for i in range(3)))
    glow=Image.new('RGB',(W,H),(0,0,0)); ImageDraw.Draw(glow).ellipse([W*0.1,H*0.25,W*0.9,H*0.6],fill=(40,60,110))
    im=Image.blend(im,Image.composite(glow,im,glow.convert('L').filter(ImageFilter.GaussianBlur(160))),1.0)
    return im
def ctext(d,y,txt,font,fill):
    for line in txt.split('\n'):
        bb=d.textbbox((0,0),line,font=font,direction='rtl',language='ar')
        d.text(((W-(bb[2]-bb[0]))/2-bb[0],y),line,font=font,fill=fill,direction='rtl',language='ar')
        y+=int(font.size*1.45)
    return y
logo=Image.open(R+'assets/logo.jpg').convert('RGB')
def mask_circle(im):
    m=Image.new('L',im.size,0); ImageDraw.Draw(m).ellipse([0,0,*im.size],fill=255); return m
def scene(i,cap,ct,cb):
    im=bg(); d=ImageDraw.Draw(im)
    lg=logo.resize((120,120)); im.paste(lg,(W-120-60,140),mask_circle(lg))
    d.text((W-200,200),"ميكا",font=ImageFont.truetype(FB,52),fill=GOLD,anchor='rm',direction='rtl',language='ar')
    if cap is None: # end card
        lg=logo.resize((360,360)); im.paste(lg,((W-360)//2,430),mask_circle(lg))
        y=ctext(d,860,"بوت ميكافيلي البورصة",ImageFont.truetype(FB,78),WHITE)
        d.rounded_rectangle([140,y+40,W-140,y+190],radius=75,fill=GOLD)
        f=ImageFont.truetype(FB,64); d.text((W/2,y+115),"Start  اضغط",font=f,fill=BG1,anchor='mm',direction='rtl',language='ar')
        d.text((W/2,y+300),"t.me/Machiavelli_Borsa_bot",font=ImageFont.truetype(FM,50),fill=WHITE,anchor='mm')
        ctext(d,H-330,"مجاني على تليجرام\nمش توصية بالشراء أو البيع",ImageFont.truetype(FM,44),GREY)
    else:
        n=cap.count('\n')+1; f=ImageFont.truetype(FB,110 if n<3 else 96)
        y=ctext(d,560 if ct else 760-n*70,cap,f,WHITE)
        if ct:
            x0,x1,y0=110,W-110,y+70; d.rounded_rectangle([x0+12,y0+14,x1+12,y0+350],radius=48,fill=(5,10,22))
            d.rounded_rectangle([x0,y0,x1,y0+340],radius=48,fill=(28,48,88),outline=GOLD,width=5)
            d.rectangle([x1-22,y0+40,x1,y0+300],fill=GOLD)
            ctext(d,y0+60,ct,ImageFont.truetype(FB,72),GOLD)
            ctext(d,y0+190,cb,ImageFont.truetype(FM,52),WHITE)
        ctext(d,H-230,"مش توصية بالشراء أو البيع",ImageFont.truetype(FM,38),GREY)
    p=f'{OUT}/s{i:02d}.png'; im.save(p); return p
async def tts(t,p):
    import time
    for k in range(8):
        try: await edge_tts.Communicate(t,'ar-EG-ShakirNeural',rate='+4%').save(p); return
        except Exception as e: print('retry',k,e.__class__.__name__,flush=True); await asyncio.sleep(10*(k+1))
    raise SystemExit('tts failed')
parts=[]
for i,(sp,cap,ct,cb) in enumerate(S):
    png=scene(i,cap,ct,cb); mp3=f'{OUT}/s{i:02d}.mp3'
    if not os.path.exists(mp3): asyncio.run(tts(sp,mp3))
    dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',mp3]))+0.45
    fr=int(dur*30); mp4=f'{OUT}/s{i:02d}.mp4'
    vf=(f"scale=1188:2112,zoompan=z='min(1+0.0009*on,1.08)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d={fr}:s={W}x{H}:fps=30,"
        f"fade=in:st=0:d=0.2,fade=out:st={dur-0.2:.2f}:d=0.2")
    subprocess.run(['ffmpeg','-v','error','-y','-loop','1','-i',png,'-i',mp3,'-vf',vf,'-af',f'apad,atrim=0:{dur:.2f}','-t',f'{dur:.2f}',
        '-c:v','libx264','-pix_fmt','yuv420p','-preset','medium','-crf','20','-c:a','aac','-ar','44100','-b:a','128k',mp4],check=True)
    parts.append(mp4)
open(f'{OUT}/list.txt','w').write(''.join(f"file '{p}'\n" for p in parts))
subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',f'{OUT}/list.txt','-c','copy','-movflags','+faststart',f'{OUT}/mika_promo.mp4'],check=True)
print(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'{OUT}/mika_promo.mp4']).decode())
