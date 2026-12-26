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
b.ops.object.empty_add();h=b.context.object
ball((0,0,0),(1.09,.91,.99),fur,h)
ball((0,-.79,-.23),(.52,.24,.36),snow,h)
ball((0,-1.04,-.125),(.165,.09,.108),ink,h)
ball((0,0,-1.42),(.96,.72,.82),blue)
ball((0,-.1,-.88),(1,.68,.27),navy)
ball((0,-.13,-.93),(1.03,.71,.25),blue)
curve([(1.12*m.cos(t*.031416),0,1.12*m.sin(t*.031416)-.03) for t in range(101)],navy,.064,h)
eyes=[];brows=[];paws=[]
for d in [-1,1]:
 ball((d*.76,0,.69),(.37,.28,.36),fur,h)
 ball((d*.79,-.19,.73),(.22,.115,.203),pink,h)
 ball((d*1.06,0,-.04),(.235,.4,.44),navy,h)
 ball((d*1.16,-.02,-.04),(.207,.375,.39),blue,h)
 ball((d*1.27,-.05,-.04),(.12,.27,.269),coral,h)
 eye=ball((d*.446,-.834,.075),(.122,.096,.159),ink,h);eyes.append(eye)
 ball((-.24,-.92,.37),(.23,.14,.175),snow,eye)
 ball((d*.655,-.719,-.158),(.126,.038,.064),pink,h).rotation_euler.z=d*.57
 brows.append(ball((d*.458,-.77,.339),(.119,.039,.037),brown,h))
 paws.append(ball((d*.74,-.81,-1.15),(.284,.264,.32),fur))
for pos,power,size in [((-4,-5,5),650,4),((4,-3,1),210,3),((2,2,4),850,3)]:
 b.ops.object.light_add(type='AREA',location=pos);a=b.context.object;a.data.energy=power;a.data.shape='DISK';a.data.size=size;a.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(0,-8,-.09),rotation=(m.pi/2,0,0));S.camera=b.context.object;S.camera.data.type='ORTHO';S.camera.data.ortho_scale=2.99
# direction, blink, expression, head tilt, paw lift
frames=[(0,0,0,0,0),(0,.6,0,0,0),(0,.97,0,0,0)]+[(i/3,0,0,0,.17) for i in range(-3,4)]+[(0,0,i/5,-i*.036,i*.18) for i in range(1,6)]+[(0,0,-i/5,i*.051,.04) for i in range(1,6)]+[(0,.95,0,0,i*.27) for i in range(1,6)]
for i,(turn,blink,mood,tilt,lift) in enumerate(frames):
 h.rotation_euler=(.14*mood-(.20 if 3<=i<=9 else 0),tilt,turn*.29)
 for eye,brow,paw,d in zip(eyes,brows,paws,[-1,1]):
  eye.scale.z=.153*(1-blink*.94)
  brow.rotation_euler.y=-d*mood*.48
  brow.location.z=.339+.026*mood
  paw.location=(d*(.74-.30*lift if i>=20 else .74+.25*lift),-1.04,-1.15+lift)
 pts=[(t*.25,-1.038+.032*t*t,-.345+.095*mood*(2*t*t-1)) for t in [j/16 for j in range(-16,17)]]
 mouth=curve(pts,ink,.025,h)
 S.render.filepath='/tmp/bear/%02d.png'%i
 b.ops.render.render(write_still=True)
 b.data.objects.remove(mouth,do_unlink=True)
