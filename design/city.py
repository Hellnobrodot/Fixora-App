"""Build editable Lottie scenes and compact animation atlases for existing native clients."""
import json,math
from rlottie_python import LottieAnimation
from PIL import Image
from pathlib import Path
dst=Path('design/lottie')
K=lambda x:{'a':0,'k':x}
def color(s):return [int(s[i:i+2],16)/255 for i in (0,2,4)]+[1]
def rect(x,y,w,h,c,r=0):return ({'ty':'rc','d':1,'p':K([x,y]),'s':K([w,h]),'r':K(r)},c)
def oval(x,y,w,h,c):return ({'ty':'el','d':1,'p':K([x,y]),'s':K([w,h])},c)
def path(points,c):
 zeros=[[0,0]]*len(points)
 return ({'ty':'sh','ks':K({'i':zeros,'o':zeros,'v':points,'c':True})},c)
def line(x,y,X,Y,w,c):
 l=max(math.hypot(X-x,Y-y),.01);a=(Y-y)*w/l/2;b=(x-X)*w/l/2
 return path([[x+a,y+b],[X+a,Y+b],[X-a,Y-b],[x-a,y-b]],c)
def layer(name,parts,dx=0,dy=0):
 p=K([0,0,0])
 if dx or dy:
  p={'a':1,'k':[{'t':t,'s':[dx*v,dy*v,0],'e':[dx*(1-v),dy*(1-v),0],'i':{'x':.67,'y':1},'o':{'x':.33,'y':0}} for t,v in [(0,0),(15,1),(30,0)]]}
 shapes=[]
 for item,c in reversed(parts):
  shapes.append({'ty':'gr','it':[item,{'ty':'fl','c':K(color(c)),'o':K(100),'r':1},{'ty':'tr','a':K([0,0]),'p':K([0,0]),'s':K([100,100]),'r':K(0),'o':K(100),'sk':K(0),'sa':K(0)}]})
 layers.insert(0,{'nm':name,'ind':len(layers)+1,'ty':4,'ip':0,'op':30,'st':0,'sr':1,'ks':{'p':p,'s':K([100,100,100]),'r':K(0),'a':K([0,0,0]),'o':K(100)},'shapes':shapes})
ink='102756';blue='2D7FF9';navy='114AB9';sky='CDE6FF';pale='94D6FF';white='FFFFFF';gold='FFBB31';red='FF705B';skin='9D5039';aqua='5DE0F2';deep='071B44'
def person(x,y,s,shirt,work=False,laptop=False,d=1):
 def pos(u,v):return (x+s*d*u,y+s*v)
 def L(a,b,c,e,w,col):return line(*pos(a,b),*pos(c,e),s*w,col)
 def O(a,b,w,h,c):return oval(*pos(a,b),w*s,h*s,c)
 def R(a,b,w,h,c,r=0):return rect(*pos(a,b),s*w,s*h,c,s*r)
 p=[O(0,0,33,4,navy)]
 if work:p.extend([R(-6,-26,21,6,navy),R(-13,-34,5,24,navy),R(-8,-12,4,24,ink),L(0,-26,19,-22,9,ink),L(19,-22,26,-2,7,ink),L(0,-26,8,-21,9,deep),L(8,-21,6,-2,7,deep)])
 else:
  for t in [-1,1]:p.extend([L(t*3,-32,t*7,-2,6,ink),R(t*7+2,-1,10,4,deep,2)])
 p.extend([R(0,-42,19,28,shirt,6),R(0,-57,6,9,skin),O(1,-64,14,17,skin),O(-1,-70,16,11,deep),O(-5,-66,7,11,deep),O(5,-64,1.6,1.6,deep)])
 if work:p.extend([R(0,-72,19,6,blue,3),R(7,-70,14,3,blue,1)])
 else:p.append(O(-7,-73,10,10,deep))
 p.extend([L(-5,-50,-7,-38,6,shirt),L(-7,-38,12,-35,4,skin),L(6,-50,10,-40,5,shirt),L(10,-40,23,-39,4,skin)])
 if work:p.extend([R(24,-32,39,4,white,1),R(39,-16,3,32,ink),R(12,-16,3,32,ink),R(22,-35,20,3,ink,1)])
 if laptop:p.extend([R(21,-36,24,2,white),L(29,-36,34,-53,13,ink),L(29,-36,33,-52,10,pale)])
 layer('Technician' if work else 'Customer',p,0 if work else d*s*2,0)
 if work:layer('Moving driver',[L(22,-36,17,-47,2,deep),L(20,-41,17,-49,4,gold),O(19,-41,5,5,skin)],s*1.8,-s*3)
def iso(n):
 layer('Base',[oval(240,392,340,31,navy),path([(28,304),(227,218),(452,303),(452,325),(248,409),(28,324)],deep),path([(28,304),(227,208),(452,303),(248,392)],ice:=pale)])
 if n==1:
  layer('Open phone',[rect(215,248,148,259,ink,23),rect(215,241,142,253,deep,22),rect(215,240,127,238,blue,18),rect(215,263,101,148,ink,10),rect(215,270,65,5,white),rect(215,282,43,4,pale),rect(213,152,83,40,navy,9),oval(194,152,32,32,ink),oval(232,152,30,30,ink),oval(194,152,13,13,pale),oval(232,152,13,13,pale)])
  layer('Battery',[rect(218,221,44,69,white,5),rect(218,187,20,10,white,3),path([(226,194),(203,225),(217,225),(210,245),(233,214),(221,214)],gold)],0,-13)
 elif n==2:
  layer('Laptop',[rect(217,200,246,165,ink,12),rect(217,198,230,144,navy,7),path([(94,279),(340,279),(305,344),(51,344)],white),rect(179,344,256,8,ink,4),rect(179,329,70,17,pale,4)]+[rect(96+j*21-k*4,289+k*10,17,7,ink,1) for j in range(11) for k in range(3)])
  layer('Diagnostics',[line(135,202,175,202,6,aqua),line(174,200,190,173,6,aqua),line(189,174,217,229,6,aqua),line(217,229,244,201,6,aqua),line(242,202,288,202,6,aqua)],7,-9)
 else:
  layer('Shop',[rect(241,242,222,188,white),rect(241,233,183,113,ink),rect(240,312,237,60,navy),rect(240,278,250,12,white)]+[rect(125+j*29,154,30,59,gold if j%2 else red,10) for j in range(9)]+[rect(175+40*j,236,30,58,[red,blue,gold,aqua][j],5) for j in range(4)])
  layer('Delivery',[rect(244,102,60,47,gold,5),rect(244,102,11,47,white)],0,-13)
 person(364,350,1.89,red,True,False,-1);person(85,336,1.48,gold,False,True)
 for i,(x,y) in enumerate([(383,132),(87,98),(302,65)]):
  layer('Floating detail',[oval(x,y,29,29,ink),oval(x+3,y-3,29,29,gold),rect(x+3,y-3,15,3,white),rect(x+3,y-3,3,15,white)],2,-9-i*4)
for n in range(1,4):
 layers=[]
 iso(n)
 fn=dst/f'fixora{n}.json'
 fn.write_text(json.dumps(dict(v='5.12.2',fr=15,ip=0,op=30,w=480,h=480,nm='Fixora',ddd=0,assets=[],layers=layers),separators=(',',':')))
 lot=LottieAnimation.from_file(str(fn.resolve()))
 size=480 if not n else 360
 sheet=Image.new('RGBA',(size*4,size*4))
 for i in range(16):
  frame=lot.render_pillow_frame(round(i*30/16),width=size,height=size)
  sheet.paste(frame,((i%4)*size,i//4*size))
  if i==0:frame.save('/tmp/scene%d.png'%n)
 sheet.save(f'assets/city{n}.webp',quality=88,method=4)
