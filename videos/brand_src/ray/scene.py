"""Hook shot: the scales of Maat. python3 scene.py out_dir first last step scale samples"""
import sys,os,math,random,time,json,re
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'lib'))
import warnings;warnings.filterwarnings('ignore')
import bpy,numpy as np
from mathutils import Vector,Quaternion,Matrix,Euler
OUT,F0,F1,ST,SC,SPP=sys.argv[1],*[int(x) for x in sys.argv[2:7]]
FPS=30;random.seed(7);rng=np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene;D=bpy.data;col=S.collection
def add(n,d,p=None):
    o=D.objects.new(n,d);col.objects.link(o);o.parent=p;return o
def mat(n,base,metal=0,rough=.5,emit=None,es=0,**k):
    m=D.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*base,1);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough
    if emit:b.inputs['Emission Color'].default_value=(*emit,1);b.inputs['Emission Strength'].default_value=es
    for a,v in k.items():b.inputs[a.replace('_',' ')].default_value=v
    return m
def noise(m,scale,rough=None,bump=.0,tint=None,vec='Object',detail=8):
    t=m.node_tree;N=t.nodes;L=t.links;b=N['Principled BSDF'];tc=N.new('ShaderNodeTexCoord');n=N.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=detail;L.new(tc.outputs[vec],n.inputs['Vector'])
    if rough:
        r=N.new('ShaderNodeMapRange');r.inputs['To Min'].default_value,r.inputs['To Max'].default_value=rough;r.inputs['From Min'].default_value=.3;r.inputs['From Max'].default_value=.7;L.new(n.outputs[0],r.inputs[0]);L.new(r.outputs[0],b.inputs['Roughness'])
    if bump:
        p=N.new('ShaderNodeBump');p.inputs['Strength'].default_value=bump;p.inputs['Distance'].default_value=.02;L.new(n.outputs[0],p.inputs['Height']);L.new(p.outputs[0],b.inputs['Normal'])
    if tint:
        c=N.new('ShaderNodeValToRGB');c.color_ramp.elements[0].position=.3;c.color_ramp.elements[1].position=.72;c.color_ramp.elements[0].color=(*tint[0],1);c.color_ramp.elements[1].color=(*tint[1],1);L.new(n.outputs[0],c.inputs[0]);L.new(c.outputs[0],b.inputs['Base Color'])
    return m
GOLD=noise(mat('gold',(1,.62,.16),1,.2),9,(.12,.32),.05)
BRASS=noise(mat('brass',(.83,.5,.16),1,.3),14,(.2,.45),.06)
STONE=noise(mat('stone',(.3,.24,.18),0,.7),2.2,(.55,.9),.55,((.20,.145,.10),(.44,.33,.23)))
FLOOR=noise(mat('floor',(.03,.035,.06),0,.12,Coat_Weight=.6),1.6,(.05,.3),.03,((.012,.016,.035),(.05,.055,.085)))
BLUE=mat('blue',(.012,.045,.95),.0,.22,Coat_Weight=1.0)
LIME=mat('lime',(.62,1,.02),0,.3,(.5,1,.02),3.2)
INK=mat('ink',(.01,.01,.014),.6,.25)
def smooth(o,sub=0,bev=0):
    for p in o.data.polygons:p.use_smooth=True
    if bev:
        m=o.modifiers.new('b','BEVEL');m.width=bev;m.segments=3;m.limit_method='ANGLE'
    if sub:
        m=o.modifiers.new('s','SUBSURF');m.levels=m.render_levels=sub
    return o
def mesh(n,v,f,m,p=None):
    d=D.meshes.new(n);d.from_pydata(v,[],f);d.update();d.materials.append(m);return add(n,d,p)
def lathe(n,prof,m,seg=48,flute=0,p=None):
    v=[];f=[];k=len(prof)
    for i in range(seg):
        a=2*math.pi*i/seg
        for(r,z,fl)in[(x+(0,))[:3] if len(x)==2 else x for x in prof]:
            q=r*(1+flute*fl*abs(math.cos(a*8)));v.append((q*math.cos(a),q*math.sin(a),z))
    for i in range(seg):
        for j in range(k-1):
            a=i*k+j;b=((i+1)%seg)*k+j;f.append((a,b,b+1,a+1))
    return mesh(n,v,f,m,p)
def box(n,s,m,p=None,loc=(0,0,0),bev=.01):
    x,y,z=[a/2 for a in s];v=[(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    o=mesh(n,v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m,p);o.location=loc;return smooth(o,0,bev) if bev else o
# ---- temple: ONE papyrus column, instanced
C=D.collections.new('column')
def tocol(o,c):
    col.objects.unlink(o);c.objects.link(o)
prof=[(0,0),(.62,0),(.62,.16),(.5,.2),(.42,.22),(.46,.6,1),(.43,3.6,1),(.38,4.5,1),(.4,4.55),(.4,4.62),(.37,4.66),(.37,4.74),(.4,4.78),(.42,4.9),(.52,5.2),(.74,5.5),(.8,5.62),(.76,5.68),(.4,5.68),(.4,5.95),(0,5.95)]
c=lathe('col',prof,STONE,96,-.09);smooth(c);c.modifiers.new('e','EDGE_SPLIT').split_angle=.7;tocol(c,C)
r=lathe('ring',[(.415,4.0),(.445,4.0),(.445,4.045),(.415,4.045)],LIME,64);tocol(r,C)
for i in range(8):
    for s in(-1,1):
        e=add('ci',None);e.instance_type='COLLECTION';e.instance_collection=C;e.location=(s*2.15,-.6+i*2.5,0);e.rotation_euler=(0,0,i*.4)
for s in(-1,1):box('arch',(1.0,22,.7),STONE,None,(s*2.15,7,6.3),.03)
for i in range(4):box('lintel',(5.4,.75,.5),STONE,None,(0,3.6+i*5,6.9),.03)
# floor tiles by instancing
T=D.collections.new('tile');t=box('tile',(1.19,1.19,.1),FLOOR,None,(0,0,-.05),.012);tocol(t,T)
for x in range(-5,6):
    for y in range(-5,18):
        e=add('ti',None);e.instance_type='COLLECTION';e.instance_collection=T;e.location=(x*1.2,y*1.2,rng.uniform(-.006,.006))
# ---- brand face: voxel statue, geometry instancing on points
V=[];src=open('kit.js',encoding='utf8').read();m_=re.search(r"VOX=(.*?);",src,re.S)
FACE=json.load(open('vox.json'))
C2=D.collections.new('vox');vb=box('vb',(1/20.9,.14,1/20.9),BLUE,None,(0,0,0),.005);tocol(vb,C2)
fg=add('face',None);fg.location=(0,7.7,5.0);fg.scale=(4.1,)*3
for(i,j)in FACE:
    e=add('vi',None,fg);e.instance_type='COLLECTION';e.instance_collection=C2;e.location=(i/21,(hash((i,j))%7)*.006,j/21)
# ---- scale
def key(o,path,fn,idx=-1):
    for f in range(1,NF+1):
        v=fn((f-1)/FPS);setattr(o,path,v);o.keyframe_insert(path,frame=f)
NF=150
cl=lambda x:max(0.,min(1.,x))
sm=lambda x:cl(x)**2*(3-2*cl(x))
def ang(t): # + : left (feather) goes down.  gold side is down first, then the feather wins
    a0=-.2
    if t<2.15:return a0+.008*math.sin(t*3)
    u=t-2.15;return .24+(a0-.24)*math.exp(-2.6*u)*(math.cos(5.2*u)+.5*math.sin(5.2*u))
PZ=2.72;HL=.8;DROP=1.12
base=lathe('base',[(0,0),(.46,0),(.46,.07),(.4,.1),(.4,.17),(.3,.22),(.14,.27),(.07,.42),(.05,.6),(.05,1.3),(.085,1.34),(.085,1.42),(.05,1.46),(.042,2.4),(.08,2.5),(.055,2.62),(0,2.62)],BRASS,48);smooth(base,2)
piv=add('piv',None);piv.location=(0,0,PZ)
hub=lathe('hub',[(0,-.07),(.09,-.07),(.12,-.04),(.12,.04),(.09,.07),(0,.07)],GOLD,40,0,piv);hub.rotation_euler=(math.pi/2,0,0);smooth(hub,2)
fin=lathe('fin',[(0,.05),(.05,.08),(.03,.16),(.065,.24),(.02,.36),(0,.42)],GOLD,32,0,piv);smooth(fin,2)
# beam: tapered, curved, subdivided
v=[];f=[];n=25
for i in range(n):
    x=-HL+2*HL*i/(n-1);h=.03+.055*max(0,1-abs(x)/HL)**1.5;z=.05*abs(math.cos(x/HL*math.pi/2))**2
    v+=[(x,-.022,z-h/2),(x,.022,z-h/2),(x,.022,z+h/2),(x,-.022,z+h/2)]
for i in range(n-1):
    a=i*4
    for k in range(4):f.append((a+k,a+(k+1)%4,a+4+(k+1)%4,a+4+k))
f+=[(3,2,1,0),(4*n-4,4*n-3,4*n-2,4*n-1)]
smooth(mesh('beam',v,f,GOLD,piv),2)
key(piv,'rotation_euler',lambda t:(0,-ang(t),0))
def tip(s,t):
    a=ang(t);return Vector((s*HL*math.cos(a),0,PZ-(-s)*0+s*HL*math.sin(a)))
LK=D.collections.new('link')
def torus(R,r,sx):
    v=[];f=[];A,B=20,8
    for i in range(A):
        a=2*math.pi*i/A
        for k in range(B):
            b=2*math.pi*k/B;v.append(((R+r*math.cos(b))*math.cos(a)*sx,r*math.sin(b),(R+r*math.cos(b))*math.sin(a)))
    for i in range(A):
        for k in range(B):f.append((i*B+k,((i+1)%A)*B+k,((i+1)%A)*B+(k+1)%B,i*B+(k+1)%B))
    return v,f
v,f=torus(.017,.0045,.6);lk=smooth(mesh('lk',v,f,GOLD));tocol(lk,LK)
PAN={}
for s in(-1,1):
    p=add('pan%d'%s,None);PAN[s]=p
    key(p,'location',lambda t:tip(s,t))
    key(p,'rotation_euler',lambda t:(.012*math.sin(t*2.1+s),.05*(ang(t+.12)-ang(t-.05)),0))
    R=.36
    q=lathe('pn',[(0,-DROP-.075),(.12,-DROP-.072),(.26,-DROP-.045),(R,-DROP),(R+.02,-DROP+.01),(R+.012,-DROP+.02),(R-.012,-DROP+.008),(.25,-DROP-.03),(.12,-DROP-.055),(0,-DROP-.058)],GOLD,64,0,p);smooth(q,2)
    for k in range(3):
        a=2*math.pi*k/3+math.pi/2+.0;end=Vector((R*math.cos(a),R*math.sin(a),-DROP+.012));N=40
        for i in range(N):
            e=add('l',None,p);e.instance_type='COLLECTION';e.instance_collection=LK;d=end*((i+.5)/N);e.location=d
            e.rotation_mode='QUATERNION';e.rotation_quaternion=end.to_track_quat('Z','Y')@Quaternion((0,0,1),(i%2)*math.pi/2)
# gold bars on the right pan
def bar(p,loc,rz):
    L,W_,H_=.27,.115,.075;v=[]
    for z,k in((0,1),(H_,.82)):
        for a,b in((-1,-1),(1,-1),(1,1),(-1,1)):v.append((a*L/2*k,b*W_/2*k,z))
    o=mesh('bar',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],GOLD,p);o.location=loc;o.rotation_euler=(0,0,rz);return smooth(o,0,.008)
z0=-DROP-.05
for i in(-1,0,1):bar(PAN[1],(0,i*.125,z0),0)
for i in(-.5,.5):bar(PAN[1],(0,i*.125,z0+.077),0.03)
bar(PAN[1],(0,0,z0+.154),-.05)
# ---- 3D digits
FT=D.fonts.load(os.path.abspath('alex.ttf'))
def txt(s_,size,m,p,loc,ext=.018):
    c=D.curves.new('t','FONT');c.body=s_;c.font=FT;c.size=size;c.extrude=ext;c.bevel_depth=.004;c.bevel_resolution=3;c.align_x='CENTER';c.align_y='CENTER';c.materials.append(m);o=add('t',c,p);o.location=loc;o.rotation_euler=(math.pi/2,0,0);return o
txt('0.29',.25,LIME,PAN[-1],(0,-.40,-DROP-.21));txt('299',.25,LIME,PAN[1],(0,-.40,-DROP-.21))
# ---- feather, groomed hair curves
FE=add('featherRoot',None);FE.rotation_mode='QUATERNION'
def rach(u):return Vector((.055*math.sin(u*2.1),.05*u*u,-.42+.92*u))
v=[];f=[];n=40
for i in range(n):
    u=i/(n-1);c0=rach(u);r=.0085*(1-u)**.7+.0012
    for k in range(8):
        a=k*math.pi/4;v.append(c0+Vector((r*math.cos(a),r*.8*math.sin(a),0)))
for i in range(n-1):
    for k in range(8):f.append((i*8+k,i*8+(k+1)%8,i*8+8+(k+1)%8,i*8+8+k))
QU=mat('quill',(.92,.86,.7),0,.35);smooth(mesh('rach',v,f,QU,FE))
B=1500;K=14;P=[];RA=[]
for s in(-1,1):
    gap=np.sort(rng.uniform(.28,.97,7))
    for i in range(B):
        u=.17+.83*(i/B)**.95;c0=rach(u);w=.175*math.sin(math.pi*min(1,((u-.12)/.9))**.62)**.75*(1.06 if s<0 else .9)
        cl_=np.min(np.abs(gap-u));tw=(.05*np.exp(-(cl_/.008)**2));w*=rng.uniform(.965,1.02)*(1-.25*np.exp(-(cl_/.005)**2))
        downy=max(0,(.3-u)/.13)
        for k in range(K):
            q=k/(K-1);x=s*w*math.sin(q*1.15)/math.sin(1.15);z=w*(.35*q+.75*q*q)
            y=-.05*q*q*w/.17+.016*math.sin(u*38+s)*q*q+tw*q*q*rng.uniform(.5,1)+rng.normal(0,.0005)
            if downy:x+=downy*.02*math.sin(q*14+i)*q;y+=downy*.05*math.sin(q*9+i*1.7)*q;z-=downy*.05*q
            P.append((c0.x+x,c0.y+y,c0.z+z));RA.append(.00115*(1-.75*q))
hc=D.hair_curves.new('barbs');hc.add_curves([K]*(2*B));hc.attributes['position'].data.foreach_set('vector',np.array(P,'f').ravel())
ra=hc.attributes.get('radius') or hc.attributes.new('radius','FLOAT','POINT');ra.data.foreach_set('value',np.array(RA,'f'))
HM=D.materials.new('barb');HM.use_nodes=True;b=HM.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.93,.9,.82,1);b.inputs['Roughness'].default_value=.45;b.inputs['Sheen Weight'].default_value=.5;b.inputs['Transmission Weight'].default_value=.0
b.inputs['Subsurface Weight'].default_value=.0;tr=HM.node_tree.nodes.new('ShaderNodeBsdfTranslucent');tr.inputs[0].default_value=(1,.92,.72,1);mx=HM.node_tree.nodes.new('ShaderNodeMixShader');mx.inputs[0].default_value=.4;L=HM.node_tree.links;o=HM.node_tree.nodes['Material Output'];L.new(b.outputs[0],mx.inputs[1]);L.new(tr.outputs[0],mx.inputs[2]);L.new(mx.outputs[0],o.inputs[0])
hc.materials.append(HM);add('barbs',hc,FE)
qa=Quaternion((0,1,0),.25)@Quaternion((0,0,1),.35);qb=Euler((1.18,0.0,.0)).to_quaternion()@Quaternion((0,0,1),.1);qb=Quaternion((0,0,1),-1.0)@Quaternion((1,0,0),-1.28)
REL=.75;LAND=2.15
def fpos(t):
    rest=PAN[-1]
    p=tip(-1,t)+Vector((0,-.02,-DROP+.02))
    st=Vector((-.62,-.12,3.05-.12*sm(t/REL)))
    if t<REL:return st
    if t>=LAND:return p
    u=(t-REL)/(LAND-REL);e=u**1.25
    q=st.lerp(p,e);q.x+=.17*math.sin(u*math.pi*3)*(1-u)**.6*min(1,u*3);q.y+=-.1*math.sin(u*math.pi*2)*(1-u);return q
def frot(t):
    u=cl((t-REL)/(LAND-REL));q=qa.slerp(qb,sm(u));w=math.sin(u*math.pi*3+.5)*(1-u)*min(1,u*4)
    return Quaternion((0,1,0),.55*w)@Quaternion((1,0,0),.3*math.cos(u*9)*(1-u)*min(1,u*4))@q
key(FE,'location',fpos);key(FE,'rotation_quaternion',frot)
# ---- brass arm with a real IK chain
ar=D.armatures.new('arm');A=add('arm',ar);A.location=(-1.55,.35,4.75);bpy.context.view_layer.objects.active=A;bpy.ops.object.mode_set(mode='EDIT')
pt=[Vector((0,0,0)),Vector((.75,-.1,.12)),Vector((1.05,-.3,-.5)),Vector((1.0,-.4,-.85))];pb=None
for i in range(3):
    e=ar.edit_bones.new('b%d'%i);e.head=pt[i];e.tail=pt[i+1];e.parent=pb;e.use_connect=bool(pb);pb=e
bpy.ops.object.mode_set(mode='OBJECT')
tg=add('ik',None);ik=A.pose.bones['b2'].constraints.new('IK');ik.target=tg;ik.chain_count=3;ik.iterations=200
def tgp(t):
    st=fpos(min(t,REL))+Vector((0,0,.52));up=sm((t-REL)/1.0);return st+Vector((-.5*up,.1*up,.9*up))
key(tg,'location',tgp)
for i in range(3):
    ln=(pt[i+1]-pt[i]).length;r=.05-.012*i
    o=lathe('seg',[(0,0),(r*1.5,.0),(r*1.5,.05),(r*.8,.09),(r*.62,ln*.5),(r*.75,ln-.07),(0,ln-.05)],BRASS,28);o.rotation_euler=(-math.pi/2,0,0);smooth(o,2)
    o.parent=A;o.parent_type='BONE';o.parent_bone='b%d'%i;o.location=(0,-ln,0)
    j=lathe('jt',[(0,-r*1.4),(r*1.25,-r*1.4),(r*1.45,-r*1.1),(r*1.45,r*1.1),(r*1.25,r*1.4),(0,r*1.4)],INK if i%2 else GOLD,32);smooth(j,1);j.parent=A;j.parent_type='BONE';j.parent_bone='b%d'%i;j.location=(0,-ln,0);j.rotation_euler=(0,math.pi/2,0)
for s in(-1,1):
    g=box('claw',(.012,.03,.16),GOLD,A,(0,0,0),.004);g.parent_type='BONE';g.parent_bone='b2';g.rotation_mode='XYZ'
    key(g,'rotation_euler',lambda t:(math.pi/2,0,0));o0=s
    key(g,'location',lambda t:(o0*(.012+.05*sm((t-REL+.1)/.15)),.02,0))
# ---- drifting coins & dust (quaternion spin)
CN=D.collections.new('coin');cn=lathe('coin',[(0,-.006),(.045,-.006),(.05,-.004),(.05,.004),(.045,.006),(.041,.004),(0,.004)],GOLD,40);smooth(cn);cn.modifiers.new('e','EDGE_SPLIT').split_angle=.5;tocol(cn,CN)
for i in range(26):
    e=add('cn',None);e.instance_type='COLLECTION';e.instance_collection=CN;e.rotation_mode='QUATERNION'
    x=rng.uniform(-1.5,1.5);y=rng.uniform(.9,4);z=rng.uniform(1.5,9);ax=Vector(rng.normal(size=3)).normalized();w=rng.uniform(2,6);a0=rng.uniform(0,6)
    key(e,'location',lambda t:(x,y,z-1.35*t));key(e,'rotation_quaternion',lambda t:Quaternion(ax,a0+w*t))
# ---- light: Rayleigh sky, low sun, volumetric haze
W=D.worlds.new('w');S.world=W;W.use_nodes=True;N=W.node_tree.nodes;sk=N.new('ShaderNodeTexSky');sk.sky_type='MULTIPLE_SCATTERING';sk.sun_disc=False;sk.sun_elevation=math.radians(7);sk.sun_rotation=math.radians(200);sk.air_density=1.6;sk.ozone_density=4
W.node_tree.links.new(sk.outputs[0],N['Background'].inputs[0]);N['Background'].inputs[1].default_value=.16
def light(k,loc,to,e,c,size=1,**kw):
    l=D.lights.new('l',k);l.energy=e;l.color=c;o=add('l',l);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    if k=='AREA':l.size=size
    for a,v in kw.items():setattr(l,a,v)
    if k=='AREA':o.visible_volume_scatter=False
    return o
for L0,T0,E0,A0 in(((1.7,4.0,10.5),(-.65,.3,1.2),30000,.16),((1.5,4.0,10.5),(.6,.5,1.5),20000,.1),((1.6,8.0,10.5),(-1.4,5.4,0),30000,.14),((1.6,4.0,10.5),(-.1,.1,1.7),3000,.4)):light('SPOT',L0,T0,E0,(1,.72,.42),spot_size=A0,spot_blend=.25,shadow_soft_size=.05)
light('AREA',(-2.3,-2.6,3.6),(0,0,2),130,(.45,.6,1),1.6)
light('AREA',(1.9,-2.8,2.2),(.2,0,1.9),110,(1,.86,.66),1.0)
light('AREA',(0,2.2,4.9),(0,0,2.2),90,(.65,1,.12),.9)
light('AREA',(0,5.2,1.0),(0,7.7,5),500,(.25,.4,1),2)
HZ=D.materials.new('haze');HZ.use_nodes=True;n=HZ.node_tree.nodes;n.clear();vs=n.new('ShaderNodeVolumeScatter');vs.inputs['Density'].default_value=.024;vs.inputs['Anisotropy'].default_value=.55;vs.inputs['Color'].default_value=(.75,.85,1,1);oo=n.new('ShaderNodeOutputMaterial');HZ.node_tree.links.new(vs.outputs[0],oo.inputs['Volume'])
if not os.environ.get('NOV'):box('hz',(9,24,9),HZ,None,(0,8,4.4),0)
# ---- camera
cam=D.cameras.new('c');CO=add('cam',cam);S.camera=CO;CO.rotation_mode='QUATERNION';cam.lens=40;cam.sensor_fit='VERTICAL';cam.sensor_height=36;cam.dof.use_dof=True;cam.dof.aperture_fstop=2.2
def look(t):
    e=sm(t/2.1);h=sm((t-1.9)/1.6)
    tgt=Vector((-.52,0,2.72)).lerp(Vector((-.52,0,1.95)),e).lerp(Vector((0,0,2.3)),h)
    pos=Vector((-.75,-2.35,2.75)).lerp(Vector((-.62,-2.8,2.05)),e).lerp(Vector((.12-.05*(t-3),-4.95-.06*t,1.8)),h);return pos,tgt
key(CO,'location',lambda t:look(t)[0]);key(CO,'rotation_quaternion',lambda t:(look(t)[1]-look(t)[0]).to_track_quat('-Z','Y'))
key(cam.dof,'focus_distance',lambda t:(Vector((-.7*(1-sm((t-2)/1.2)),-.1,look(t)[1].z))-look(t)[0]).length)
# ---- render
S.render.engine='CYCLES';c=S.cycles;c.samples=SPP;c.use_adaptive_sampling=True;c.adaptive_threshold=float(os.environ.get('TH','.03'));c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.max_bounces=int(os.environ.get('MB','5'));c.diffuse_bounces=int(os.environ.get('DB','2'));c.glossy_bounces=3;c.volume_bounces=0;c.transmission_bounces=1;c.caustics_reflective=c.caustics_refractive=False;c.sample_clamp_indirect=4;c.use_light_tree=True
for a,v_ in(('denoising_prefilter','ACCURATE'),('volume_step_rate',4)):
    try:setattr(c,a,v_)
    except Exception as e:print(e)
R=S.render;R.resolution_x=1080;R.resolution_y=1920;R.resolution_percentage=SC;R.fps=FPS;R.use_motion_blur=True;R.motion_blur_shutter=.5;R.use_persistent_data=True;R.image_settings.file_format='PNG';R.image_settings.color_depth='16' if ST==1 else '8'
S.view_settings.view_transform='ACES 2.0';S.view_settings.exposure=0
os.makedirs(OUT,exist_ok=True);S.frame_start=1;S.frame_end=NF
for fr in range(F0,F1+1,ST):
    p=os.path.abspath(f'{OUT}/{fr:04d}.png')
    if os.path.exists(p):continue
    t=time.time();S.frame_set(fr);R.filepath=p+'.tmp.png';bpy.ops.render.render(write_still=True);os.rename(p+'.tmp.png',p);print('T',fr,round(time.time()-t,1),flush=True)
