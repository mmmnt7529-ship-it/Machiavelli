# smooth white glove hands: signed-distance capsules blended together -> mesh (skimage marching cubes) -> hands.json
import numpy as np,json,base64
from skimage.measure import marching_cubes
import trimesh,fast_simplification as FS
def cap(P,a,b,ra,rb,fl=1.):
    a=np.array(a,float);b=np.array(b,float);pa=P-a;ba=b-a;h=np.clip((pa@ba)/(ba@ba),0,1);d=pa-h[...,None]*ba
    if fl!=1.:d=d*np.array([1,1,1/fl])
    return np.linalg.norm(d,axis=-1)-(ra+(rb-ra)*h)
def rbox(P,c,h,r):
    q=np.abs(P-np.array(c,float))-(np.array(h,float)-r);return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def su(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def chain(P,pts,rs,k=.12):
    d=None
    for i in range(len(pts)-1):
        c=cap(P,pts[i],pts[i+1],rs[i],rs[i+1]);d=c if d is None else su(d,c,k)
    return d
def mesh(f,lo,hi,s,n):
    ax=[np.arange(l,h,s) for l,h in zip(lo,hi)];G=np.stack(np.meshgrid(*ax,indexing='ij'),-1);V=f(G);v,t,_,_=marching_cubes(V,0,spacing=(s,)*3);v=v+np.array(lo)
    m=trimesh.Trimesh(v,t[:,::-1]);trimesh.smoothing.filter_taubin(m,iterations=8)
    v2,t2=FS.simplify(m.vertices.astype(np.float32),m.faces.astype(np.int32),target_count=n);m=trimesh.Trimesh(v2,t2)
    if m.volume<0:m.invert()
    N=m.vertex_normals;print(len(m.vertices),len(m.faces),m.bounds.round(2).tolist());e=lambda a,t:base64.b64encode(a.astype(t).tobytes()).decode()
    return dict(p=e(m.vertices,np.float32),n=e(N,np.float32),i=e(m.faces,np.uint32))
def tap(P):
    d=chain(P,[(0,-.33,0),(0,-1.25,.1),(.02,-2.2,.14),(.1,-3.3,.02)],[.33,.36,.385,.44],.1)
    palm=rbox(P,(1.02,-4.3,-.12),(1.42,1.3,.5),.46);wr=cap(P,(1.0,-5.2,-.1),(1.0,-7.6,-.1),1.02,.96,.68);palm=su(palm,wr,.5)
    kn=None
    for x,y,r,z in[(.86,-2.98,.42,0),(1.66,-3.08,.41,-.03),(2.34,-3.34,.36,-.1)]:
        f=chain(P,[(x,y,.12+z),(x+.03,y+.62,-.32+z),(x+.02,y+.1,-1.02+z),(x,y-.7,-.92+z)],[r,r*.98,r*.94,r*.9],.1);kn=f if kn is None else su(kn,f,.05)
    th=chain(P,[(.35,-4.9,-.35),(-.55,-4.1,-.5),(-.72,-3.2,-.72),(-.35,-2.5,-.95)],[.52,.45,.4,.36],.14)
    d=su(d,kn,.05);d=su(d,palm,.26);d=su(d,th,.16)
    for x in(.55,1.25,1.95): # glove stitches
        g=cap(P,(x,-3.95,.42),(x+.03,-4.75,.42),.05,.05);d=np.maximum(d,-(g-.012))
    return d
def hold(P):
    palm=rbox(P,(.1,-2.2,-1.75),(3.2,3.5,.75),.72);wr=cap(P,(-.2,-5.2,-1.9),(-.4,-13.6,-2.6),2.35,1.95,.62);d=su(palm,wr,1.)
    for y,dy,r in[(.75,.35,.62),(-.75,.22,.65),(-2.2,.08,.64),(-3.5,-.08,.56)]:
        f=chain(P,[(2.3,y,-1.75),(4.35,y+dy*.6,-1.35),(4.72,y+dy,.05),(3.95,y+dy*1.3,.92)],[r*1.05,r,r*.92,r*.8],.2);d=su(d,f,.12)
    th=chain(P,[(-2.2,-4.6,-1.8),(-4.55,-3.3,-.95),(-4.78,-1.6,.25),(-4.05,-.2,1.0)],[1.0,.8,.72,.6],.25);return su(d,th,.4)
json.dump(dict(tap=mesh(tap,(-1.4,-7.7,-1.8),(3.1,.25,1.1),.045,26000),hold=mesh(hold,(-6,-13.8,-4.2),(6,2.2,2),.085,22000)),open('hands.json','w'))
