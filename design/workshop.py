"""Render Fixora's four product dioramas with Blender 4.3 in background mode."""
import bpy as b, math as m, sys,os
from mathutils import Vector as V
def mat(c,metal=0,r=.32):
 a=b.data.materials.new(c);a.use_nodes=True
 p=a.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,);p.inputs['Roughness'].default_value=r;p.inputs['Metallic'].default_value=metal
 return a
def finish(c,parent=None):
 o=b.context.object;o.data.materials.append(c);o.parent=parent;return o
def box(p,s,c,r=.06,parent=None):
 b.ops.mesh.primitive_cube_add(size=1,location=p)
 a=finish(c,parent);a.scale=s;b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 mod=a.modifiers.new('round','BEVEL');mod.width=min(r,min(s)*.49);mod.segments=5;mod.harden_normals=True
 a.modifiers.new('normal','WEIGHTED_NORMAL')
 return a
def ball(p,s,c,parent=None):
 b.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=18,location=p)
 a=finish(c,parent);a.scale=s;b.ops.object.shade_smooth();return a
def bar(p,q,r,c,parent=None):
 v=V(q)-V(p);b.ops.mesh.primitive_cylinder_add(vertices=40,radius=r,depth=v.length,location=(V(p)+V(q))/2)
 a=finish(c,parent);a.rotation_euler=v.to_track_quat('Z','Y').to_euler()
 mod=a.modifiers.new('soft','BEVEL');mod.width=min(r*.26,v.length*.3);mod.segments=3
 return a
def person(x,y,z,rot,col,scale=1,worker=True):
 b.ops.object.empty_add(location=(x,y,z));h=b.context.object;h.rotation_euler.z=rot;h.scale=(scale,)*3
 skin=tan if worker else cocoa
 for d in [-1,1]:
  u=d*.162
  ball((u,-.069,.112),(.143,.255,.105),snow,h)
  bar((u,0,.16),(u,0,.84),.133,ink,h)
  elbow=(d*.376,-.18,1.04)
  bar((d*.26,0,1.29),elbow,.108,col,h);ball(elbow,(.105,)*3,col,h)
  end=(d*.24,-.53,1.18 if d==1 else 1.06)
  bar(elbow,end,.084,skin,h);ball(end,(.102,)*3,skin,h)
  ball((d*.126,-.293,1.674),(.029,.027,.045),ink,h)
  ball((d*.31,0,1.66),(.055,.058,.085),skin,h)
 box((0,0,1.05),(.648,.433,.70),col,.205,h)
 bar((0,0,1.3),(0,0,1.57),.126,skin,h)
 ball((0,0,1.72),(.33,.32,.37),skin,h)
 ball((0,-.31,1.61),(.052,.06,.046),skin,h)
 ball((0,.06,1.88),(.35,.32,.257),hair,h)
 if worker:
  ball((0,0,1.97),(.37,.37,.225),col,h)
  ball((0,-.29,1.91),(.35,.26,.044),col,h)
  box((-.12,-.216,1.15),(.154,.023,.106),snow,.01,h)
  bar((.24,-.73,.315),(.24,-.49,1.34),.035,metal,h)
  bar((.24,-.51,1.25),(.24,-.445,1.53),.073,gold,h)
 else:
  ball((0,.175,2.12),(.21,.23,.22),hair,h)
  box((.20,-.56,1.27),(.24,.05,.43),blue,.023,h)
  ball((.125,-.593,1.41),(.038,.018,.038),ink,h)
def laptop(x,y,z,k):
 b.ops.object.empty_add(location=(x,y,z));h=b.context.object;h.scale=(k,)*3
 box((0,0,0),(3,2,.122),metal,.06,h)
 box((0,-.56,.068),(1.05,.63,.02),ice,.01,h)
 for i in range(12):
  for j in range(5):box(((i-5.5)*.214,j*.193,.085),(.185,.158,.043),ink,.02,h)
 lid=box((0,1.115,1),(3,.106,2.02),metal,.05,h);lid.rotation_euler.x=-.139
 for dep,w,ht,col in [(1.053,2.94,1.96,ink),(.996,2.79,1.78,blue)]:
  o=box((0,dep,1),(w,.025,ht),col,.011,h);o.rotation_euler.x=-.139
 for i in range(3):
  bar((0,.96-i*.03,1),(0,.92-i*.03,1),.52-i*.145,[azure,snow,blue][i],h)
def phone():
 box((0,0,.16),(2.15,4.28,.28),metal,.135)
 box((0,0,.305),(2.04,4.17,.078),ink)
 box((-.22,-.39,.38),(1.27,2.45,.11),graphite)
 for i in range(4):box((-.21,-.18-i*.095,.443),(.67,.029,.014),metal)
 box((.69,0,.4),(.52,3.29,.14),navy)
 for i in range(7):
  box((.68,i*.435-1.3,.5),(.36,.31,.079),graphite if i%2 else metal)
  for d in [-1,1]:box((.68+.212*d,i*.435-1.3,.49),(.046,.19,.025),gold)
 box((-.39,1.425,.41),(1.03,.94,.18),metal)
 for x,y in [(-.619,1.61),(-.159,1.253)]:
  for j,c in enumerate([ink,graphite,navy]):bar((x,y,.49+j*.048),(x,y,.55+j*.048),.255-j*.057,c)
  ball((x-.038,y-.04,.644),(.04,.04,.01),azure)
 for i in range(8):box((i*.15-.55,-2.14,.15),(.085,.03,.06),ink)
 box((-1.61,0,1.234),(.11,4.24,2.13),ink).rotation_euler.y=-.59
 box((-1.521,0,1.276),(.075,3.94,1.91),metal).rotation_euler.y=-.59
 for y in [-1.24,1.24]:bar((-1.25,y,.645),(-.85,y,.35),.07,gold)
def store():
 box((0,1.91,1.68),(4.85,.22,3.36),navy)
 for j in range(2):
  box((0,1.57,.97+j*1.11),(4.42,.63,.102),ice)
  for i in range(6):
   x=(i-2.5)*.715
   box((x,1.59,1.445+j*1.11),(.492,.167,.827),[blue,snow,coral,azure][(i+j)%4])
   ball((x-.127,1.49,1.71+j*1.11),(.068,.02,.068),ink)
 box((0,1.5,3.44),(5,1.26,.27),blue)
 for i in range(11):
  x=(i-5)*.44
  box((x,1,3.28),(.443,1.30,.19),blue if i%2 else snow).rotation_euler.x=.33
  ball((x,.38,3.038),(.225,.145,.18),blue if i%2 else snow)
 box((0,-.11,.65),(4.35,.82,1.3),blue)
 box((0,-.11,1.34),(4.46,.92,.122),snow)
 for i in range(3):
  box((1.26,-.1,1.55+i*.27),(.86,.52,.26),gold)
  box((1.26,-.1,1.55+i*.27),(.175,.532,.267),snow)
 person(-.73,.71,0,0,coral,1.23)
 person(-.2,-1.38,0,2.55,azure,1.17,False)
def run(n):
 global snow,metal,navy,ink,blue,ice,coral,hair,tan,cocoa,gold,graphite,azure
 b.ops.wm.read_factory_settings(use_empty=True)
 snow,metal,navy,ink,blue,ice,coral,hair,tan,cocoa,gold,graphite,azure=[mat(c,v) for c,v in [('fffdf7',0),('b9c6d5',.83),('142c68',.16),('0b1221',.1),('105cf9',.15),('c0e4ff',.12),('ff5131',.07),('241723',0),('bc643b',0),('80412e',0),('ffa919',.34),('384054',.46),('51caff',.1)]]
 S=b.context.scene;S.render.engine='CYCLES';S.cycles.samples=int(os.getenv('SAMPLES','8'));S.cycles.use_denoising=False;S.cycles.max_bounces=4
 S.render.resolution_x=S.render.resolution_y=int(os.getenv('SIZE','760'));S.render.resolution_percentage=100;S.render.film_transparent=True
 S.world=b.data.worlds.new('day');S.world.color=(.53,.62,.84);S.view_settings.look='AgX - Medium High Contrast'
 if n==0:
  box((0,0,-.24),(8.2,7.65,.48),blue,.23);box((0,0,.005),(8,7.44,.087),ice)
  store()
  for d in [-1,1]:
   for j in range(3):
    ht=2.63+j*.62
    box((d*3.37,1.12+j*1.08,ht/2),(1.23,1,ht),[azure,blue,navy][j])
    for i in range(int(ht/.6)):box((d*3.37,.595+j*1.08,.45+i*.61),(.91,.052,.242),ice)
   box((d*2.44,-2,.51),(2.13,1.02,1.02),navy)
   box((d*2.44,-2,1.04),(2.23,1.09,.14),snow)
   person(d*2.48,-1.18,.04,-.28*d,coral if d==1 else blue,1.08)
   if d==1:laptop(2.32,-2,1.15,.45)
   else:
    for i in range(3):box((-3+i*.5,-2,1.13),(.38,.75,.068),ink)
  person(-1.67,-3.01,.04,2.42,coral,1,False)
 else:
  box((0,0,-.22),(5.58,5.02,.43),navy,.21);box((0,0,-.023),(5.43,4.87,.115),ice,.05)
  if n==1:
   phone();person(1.85,.48,.04,-1.32,coral,1.41)
   for i in range(3):
    x=1.65+i*.32
    bar((x,-1.34,.04),(x,-1.34,.29),.056,metal);bar((x,-1.34,.28),(x,-1.34,.37),.112,gold)
  if n==2:
   laptop(-.44,0,.16,1.21);person(2.08,-.45,.05,-1.35,blue,1.32)
   for i in range(2):
    bar((-1.99,-1.61-i*.27,.14),(.3,-1.61-i*.27,.14),.043,metal)
    bar((-1.99,-1.61-i*.27,.14),(-.92,-1.61-i*.27,.14),.106,[blue,coral][i])
  if n==3:store()
 for pos,w,size in [((-4,-5,8),1150,5),((4,-4,5),440,4),((1,4,6),1100,3)]:
  b.ops.object.light_add(type='AREA',location=pos);a=b.context.object;a.data.energy=w;a.data.shape='DISK';a.data.size=size;a.rotation_euler=(-V(pos)).to_track_quat('-Z','Y').to_euler()
 pos=[(1,-15,8),(6,-9,9),(6,-10,7),(6,-10,6)][n]
 b.ops.object.camera_add(location=pos);S.camera=b.context.object;S.camera.rotation_euler=(V((0,0,[2.18,1.04,1,1.47][n]))-V(pos)).to_track_quat('-Z','Y').to_euler();S.camera.data.type='ORTHO';S.camera.data.ortho_scale=[9.32,8.03,7.98,7.8][n]
 if os.getenv('TURN'):
  target=V((0,0,[2.18,1.04,1,1.47][n]))
  from mathutils import Matrix
  for k in range(1,10):
   t=k/9
   eye=Matrix.Rotation(t*.95,3,'Z') @ (V(pos)-target)
   eye.z=eye.z*(1-t)-1*t
   S.camera.location=target+eye
   S.camera.rotation_euler=(-eye).to_track_quat('-Z','Y').to_euler()
   S.camera.data.ortho_scale=[9.32,8.03,7.98,7.8][n]+.9*t
   S.render.filepath='/tmp/spin%d-%d.png'%(n,k)
   b.ops.render.render(write_still=True)
 else:
  S.render.filepath='/tmp/workshop%d.png'%n;b.ops.render.render(write_still=True)
for n in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else range(4)):run(int(n))
