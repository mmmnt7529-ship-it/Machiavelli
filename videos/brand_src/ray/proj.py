# project anchors with the scene's own maths -> anch.json
import re,os,sys
src=open('scene.py').read().split('# ---- render')[0]
sys.argv=['scene.py','x','1','1','1','40','1'];__file__=os.path.abspath('scene.py')
exec(src)
from bpy_extras.object_utils import world_to_camera_view as w
S.render.resolution_x=1080;S.render.resolution_y=1920;o={}
for fr in range(1,NF+1,1):
    S.frame_set(fr);t=(fr-1)/30;L=[]
    for s in(-1,1):
        q=PAN[s].matrix_world@Vector((0,-.40,-DROP-.40));c=w(S,CO,q);L+=[c.x*1080,(1-c.y)*1920]
    o[fr]=L
json.dump(o,open('anch.json','w'));print(o[30],o[70],o[150])
