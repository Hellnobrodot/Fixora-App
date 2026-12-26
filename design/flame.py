import bpy as b, math as m, sys, os
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene
S.render.engine='CYCLES'
S.cycles.samples=12
S.cycles.use_denoising=False
S.render.resolution_x=S.render.resolution_y=360
S.render.resolution_percentage=100
S.render.film_transparent=True
S.world=b.data.worlds.new('studio')
S.world.color=(.55,.62,.8)
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
def mat(c,r=.45):
 a=b.data.materials.new(c);a.use_nodes=True
 p=a.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,);p.inputs['Roughness'].default_value=r
 return a
fur=mat('fff1d8');snow=mat('ffffff');pink=mat('ff9585');ink=mat('201426',.17);blue=mat('115bee');navy=mat('102959');coral=mat('ff513b');brown=mat('653b2b')
def ball(pos,scale,color,parent=None):
 b.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24,location=pos)
 a=b.context.object;a.scale=scale;a.parent=parent;a.data.materials.append(color);b.ops.object.shade_smooth();return a
def curve(points,col,r,parent):
 cu=b.data.curves.new('line','CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=4
 sp=cu.splines.new('POLY');sp.points.add(len(points)-1)
 for v,p in zip(sp.points,points):v.co=(*p,1)
 a=b.data.objects.new('line',cu);S.collection.objects.link(a);a.parent=parent;cu.materials.append(col);return a
S.cycles.samples=9
S.render.resolution_x=S.render.resolution_y=372
import random
random.seed(7)
b.ops.object.empty_add();h=b.context.object
fuzz=mat('1974ff',.76);royal=mat('0050db'); glow=mat('ffaf1f')
def tuft(x,z,sx,sy,sz,bend):
 o=ball((x,0,z),(sx,sy,sz),fuzz)
 for v in o.data.vertices:
  t=v.co.z;v.co.x+=bend*(t+1)**2/4;v.co.x*=1-.28*t;v.co.y*=1-.21*t
 return o
pieces=[ball((0,0,-.26),(1.01,.744,.784),fuzz),tuft(-.636,.189,.335,.48,.87,.012),tuft(-.062,.393,.672,.626,1.028,.81),tuft(.65,.17,.354,.465,.67,.248)]
b.ops.object.select_all(action='DESELECT')
for a in pieces:a.select_set(True)
b.context.view_layer.objects.active=pieces[0]
b.ops.object.join();body=b.context.object;b.ops.object.transform_apply(location=False,rotation=False,scale=True)
body.data.remesh_voxel_size=.029
b.ops.object.voxel_remesh()
mod=body.modifiers.new('soft','SMOOTH');mod.iterations=14;mod.factor=.8;b.ops.object.modifier_apply(modifier=mod.name)
b.ops.object.shade_smooth();body.parent=h
def coat(o,count,length):
 b.context.view_layer.objects.active=o
 b.ops.object.particle_system_add()
 ps=o.particle_systems[-1].settings;ps.type='HAIR';ps.count=count;ps.hair_length=length;ps.hair_step=2;ps.radius_scale=.003;ps.root_radius=.62;ps.tip_radius=.06;ps.child_type='INTERPOLATED';ps.rendered_child_count=6;ps.roughness_1=.012;ps.roughness_endpoint=.024
coat(body,9800,.045)
eyes=[];paws=[];pupils=[]
for d in [-1,1]:
 ball((d*.284,0,-1.09),(.252,.256,.305),royal)
 ball((d*.284,-.097,-1.258),(.262,.342,.168),royal)
 eye=ball((d*.23,-.669,.199),(.234,.196,.24),snow,h);eyes.append(eye)
 pupil=ball((.22,-.895,.04),(.493,.338,.785),ink,eye);pupils.append(pupil)
 ball((-.196,-.919,.425),(.151,.094,.112),snow,pupil)
 paw=ball((d*.52,-.725,-.504),(.325,.228,.178),fuzz,h);paws.append(paw);coat(paw,1150,.115)
gem=ball((0,-.85,-.54),(.185,.125,.192),glow,h)
for v in gem.data.vertices:
 t=v.co.z;v.co.x=v.co.x*(1-.53*t)-.21*t;v.co.z+=.54*max(t,0)**4
b.ops.object.light_add(type='POINT',location=(0,-1.05,-.52));light=b.context.object;light.data.energy=8;light.data.color=(1,.394,.018);light.data.shadow_soft_size=.16
for pos,power,size in [((-4,-5,5),570,4),((4,-2,1),115,3),((2,2,4),740,3)]:
 b.ops.object.light_add(type='AREA',location=pos);a=b.context.object;a.data.energy=power;a.data.shape='DISK';a.data.size=size;a.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(0,-8,0),rotation=(m.pi/2,0,0));S.camera=b.context.object;S.camera.data.type='ORTHO';S.camera.data.ortho_scale=3.17
frames=[(.32,0,0,0),(0,.6,0,0),(0,.97,0,0)]+[(i/3,0,0,0) for i in range(-3,4)]+[(0,0,i/5,0) for i in range(1,6)]+[(0,0,-i/5,0) for i in range(1,6)]+[(0,.95,0,i/5) for i in range(1,6)]
for i in [0,14,19,24]+[v for v in range(25) if v not in [0,14,19,24]]:
 turn,blink,mood,lift=frames[i]
 h.rotation_euler=(.034*mood,-.12*mood,turn*.186)
 for eye,pupil,paw,d in zip(eyes,pupils,paws,[-1,1]):
  eye.scale.z=.24*(1-blink*.93);pupil.location.x=turn*.4;pupil.location.z=-.19 if 3<=i<=9 else .04
  paw.location=(d*(.497-.245*lift),-.748-.285*lift,-.536+.736*lift)
  paw.rotation_euler.y=d*(.14+.415*lift)
 pts=[(t*.205,-.773+.022*t*t,-.15+.086*mood*(1.8*t*t-1)) for t in [j/16 for j in range(-16,17)]]
 mouth=curve(pts,ink,.021,h);mouth.hide_render=not mood
 S.render.filepath='/tmp/flame/%02d.png'%i;b.ops.render.render(write_still=True);b.data.objects.remove(mouth,do_unlink=True)
