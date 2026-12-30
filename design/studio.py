"""Render Fixora's Studio miniatures with blender -b -P design/studio.py."""
import os
import bpy as b
from math import pi
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
s.cycles.use_denoising=False
s.cycles.samples=24
s.render.resolution_x=s.render.resolution_y=320
s.render.resolution_percentage=100
s.render.film_transparent=True
s.world=b.data.worlds.new('Sky')
s.world.color=(.45,.52,.75)
blue=(.025,.17,.94)
ice=(.63,.88,1)
navy=(.013,.04,.29)
aqua=(.03,.72,.94)
white=(1,1,1)
def aim(obj):
    obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(3,-8,3.6))
s.camera=b.context.object
aim(s.camera)
s.camera.data.type='ORTHO'
s.camera.data.ortho_scale=4.3
for loc,power in [((-3,-4,6),650),((3,2,4),820)]:
    b.ops.object.light_add(type='AREA',location=loc)
    light=b.context.object
    aim(light)
    light.data.energy=power
    light.data.size=4
def finish(c):
    obj=b.context.object
    m=b.data.materials.new('Glaze')
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*c,1)
    shader.inputs['Roughness'].default_value=.24
    obj.data.materials.append(m)
    return obj
def box(pos,dims,c,r=.1,angle=0):
    b.ops.mesh.primitive_cube_add(size=1,location=pos)
    o=finish(c)
    o.dimensions=dims
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.y=angle
    bevel=o.modifiers.new('Rounded','BEVEL')
    bevel.width=r
    bevel.segments=8
    o.modifiers.new('Normals','WEIGHTED_NORMAL')
def ring(pos,r,t,c):
    b.ops.mesh.primitive_torus_add(location=pos,rotation=(pi/2,0,0),major_radius=r,minor_radius=t,major_segments=64,minor_segments=24)
    finish(c)
def render(name):
    s.render.filepath=os.path.abspath('assets/studio/'+name+'.png')
    b.ops.render.render(write_still=True)
    for o in list(s.objects):
        if o.type=='MESH': b.data.objects.remove(o,do_unlink=True)
box((0,0,-.32),(2.85,1.32,2.05),blue,.29)
ring((0,0,.84),.65,.15,aqua)
box((0,-.67,-.29),(1.22,.14,.3),white)
box((0,-.67,-.29),(.3,.14,1.22),white)
render('services')
box((0,0,-.35),(2.65,1.65,2),aqua,.24)
box((0,-.82,-.48),(1.15,.12,1.66),navy)
for i in range(-2,3):
    box((i*.6,-.24,.76),(.62,2.14,.64),blue if i%2==0 else white,.23)
box((.32,-.92,-.5),(.16,.15,.16),ice)
render('shop')
box((0,0,0),(2.28,.43,2.86),blue,.21)
box((0,-.21,0),(1.98,.16,2.55),ice,.08)
for i,w in enumerate([1.4,1.4,.8]):
    box((w/2-.72,-.31,.52-i*.44),(w,.09,.14),navy,.044)
box((0,-.24,1.25),(1.06,.32,.48),aqua,.13)
render('note')
