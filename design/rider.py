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
from fontTools.svgLib.path import parse_path
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
layers=[]
class Pen(BasePen):
 def __init__(self,transform=lambda p:p):
  super().__init__(None);self.shapes=[];self.transform=transform
 def _moveTo(self,p):
  self.v=[];self.i=[];self.o=[];self._lineTo(p)
 def _lineTo(self,p):
  self.v.append(self.transform(p));self.i.append([0,0]);self.o.append([0,0])
 def _curveToOne(self,a,b,c):
  self.o[-1]=[x-y for x,y in zip(self.transform(a),self.v[-1])]
  self._lineTo(c);self.i[-1]=[x-y for x,y in zip(self.transform(b),self.v[-1])]
 def close(self,closed):
  self.shapes.append({'ty':'sh','ks':K(dict(v=self.v,i=self.i,o=self.o,c=closed))})
 def _closePath(self):self.close(True)
 def _endPath(self):self.close(False)
def P(d,c):
 p=Pen();parse_path(d,p);return p.shapes[0],c
def marks(name,ls,dy):
 layer(name,[],0,dy)
 for d,c,w in ls:
  a=P(d,c)[0]
  layers[0]['shapes'].append({'ty':'gr','it':[a,{'ty':'st','c':K(color(c)),'o':K(100),'w':K(w),'lc':2,'lj':2},{'ty':'tr','a':K([0,0]),'p':K([0,0]),'s':K([100,100]),'r':K(0),'o':K(100),'sk':K(0),'sa':K(0)}]})
def keys(times,values):
 return {'a':1,'k':[{'t':t,'s':v,'e':values[(i+1)%len(values)],'i':{'x':.67,'y':.67},'o':{'x':.33,'y':.33}} for i,(t,v) in enumerate(zip(times,values))]}
B='080715';R='FF5126';W='FFFFFF';F='FFE3D9';L='C9D3FF';U='898BEE'
layer('Road shadow',[oval(681,737,880,22,'1967D7')])
for i in range(5):
 layer('Exhaust vapor '+str(i),[oval(0,0,115,60,W)])
 ks=layers[0]['ks'];phase=i*6;times=[phase-30,phase-15,phase,phase+15,phase+30]
 ks['p']=keys(times,[[366,630,0],[205,612-i%2*37,0],[56,560-i%2*45,0],[205,612-i%2*37,0],[56,560-i%2*45,0]])
 # Reset each puff behind the tailpipe.
 tt=[phase-30,phase-15,phase-1,phase,phase+15,phase+29,phase+30]
 ks['p']=keys(tt,[[355,625,0],[211,616-i%2*31,0],[58,555-i%2*50,0]]*2+[[355,625,0]])
 ks['s']=keys(tt,[[9,9,100],[55,59,100],[124,138,100]]*2+[[9,9,100]])
 ks['o']=keys(tt,[[0],[95],[0]]*2+[[0]])
layer('Rear foot and mirror',[P('M748 481 L820 459 Q814 508 824 566 Q848 663 763 559Z',B),oval(803,591,17,12,W),line(849,202,878,225,4,B),line(878,222,865,274,4,B),oval(851,208,25,52,B)],0,-6)
layer('Chassis',[P('M344 563 Q392 490 487 407 L707 407 Q560 586 711 599 L834 599 Q903 515 800 321 L834 316 L861 322 Q899 377 900 433 Q942 451 948 485 Q826 503 848 636 L379 636 Q311 627 344 563Z',W),P('M864 627 C847 502 990 441 1061 554 L1026 570 C977 498 879 545 905 627Z',W),oval(882,294,31,55,U),P('M804 294 L862 265 L881 265 L881 318 L809 339Z',W),rect(575,422,262,37,B,18),rect(343,585,48,23,R,10)],0,-6)
marks('Rear panel',[('M364 573 C496 346 689 476 555 638',B,3)],-6)
for x in (450,989):
 layer('Wheel',[oval(0,0,166,166,B),oval(0,0,100,100,U),oval(0,0,93,93,B),oval(0,48,13,6,W),oval(0,-48,13,6,W)])
 ks=layers[0]['ks'];ks['p']=K([x,654,0]);ks['r']=keys([0,30],[[0],[720]])
layer('Box fins',[path([(206,191),(251,191),(295,246),(246,246)],F),path([(424,246),(464,190),(511,190),(469,246)],F)],0,-9)
layer('Cargo',[P('M245 245 L397 245 L427 381 L301 381 Q273 383 270 359Z',W),P('M294 245 L471 245 L497 375 L319 375Z',R),rect(398,378,201,13,B,6)],0,-9)
font=TTFont('node_modules/@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf')
x=329;scale=43/font['head'].unitsPerEm
for char in 'Fixora':
 name=font.getBestCmap()[ord(char)];pen=Pen(lambda p:[x+p[0]*scale,322-p[1]*scale]);font.getGlyphSet()[name].draw(pen)
 layer(char,[rect(0,0,1,1,W)],0,-9)
 it=layers[0]['shapes'][0]['it'];it[:1]=pen.shapes;it[-2]['r']=2
 x+=font['hmtx'][name][0]*scale
layer('Shoes',[P('M681 514 L765 578 Q743 636 746 713 Q735 758 697 689 L675 612 Q627 668 633 616Z',B),oval(716,696,14,21,W),oval(648,609,9,20,W)],0,-6)
layer('Rider',[P('M534 282 L661 304 C827 306 844 361 826 500 L789 487 L759 598 L672 531 L739 403 C553 411 455 406 534 282Z',R),P('M695 100 C636 63 652 160 609 122 C561 112 567 166 604 164 C594 192 667 177 702 143Z',B),oval(681,83,40,40,B),P('M660 191 L694 120 C699 72 765 76 754 124 Q746 160 714 157 L694 190Z',F),P('M684 112 Q699 79 727 88 Q702 92 697 113Z',B),oval(755,97,17,17,B),oval(732,108,13,15,B),P('M535 288 Q633 115 701 174 Q711 222 642 307Z',L)],0,-10)
marks('Seams',[('M557 295 Q504 407 684 381 Q780 362 768 415 L705 550',F,2),('M733 569 Q872 338 733 340',F,2),('M735 402 Q748 371 758 395',B,3),('M740 116 Q751 127 748 110',B,3),('M685 126 L696 131',B,2),('M605 230 L622 196',B,3)],-10)
layer('Throttle',[line(794,327,837,308,18,U),P('M609 226 Q645 228 673 253 L653 287 C748 256 832 260 826 324 L800 332 L785 307 C615 429 514 362 609 226Z',F)],0,-9)
marks('Glove',[('M633 294 L655 287',B,3),('M803 297 Q816 307 818 323',B,3),('M797 302 Q807 312 811 328',B,3),('M790 309 L801 331',B,3)],-9)
for item in layers:
 for prop in item['ks'].values():
  if prop['a']: prop['k'][-1]={'t':prop['k'][-1]['t']}
file=dst/'delivery.json'
file.write_text(json.dumps(dict(v='5.12.2',fr=30,ip=0,op=30,w=1160,h=800,nm='Fixora delivery',ddd=0,assets=[],layers=layers),separators=(',',':')))
lot=LottieAnimation.from_file(str(file.resolve()))
sheet=Image.new('RGBA',(580*4,400*6));frames=[]
for n in range(24):
 a=lot.render_pillow_frame(round(n*30/24),width=580,height=400)
 a=Image.frombytes("RGBa",a.size,a.tobytes()).convert("RGBA")
 sheet.paste(a,(n%4*580,n//4*400))
 frame=Image.new('RGB',a.size,'#2D7FF9');frame.paste(a,(0,0),a);frames.append(frame)
sheet.save('assets/rider.webp',quality=91)
frames[0].save('/tmp/rider.png')
frames[0].save('/workspace/shared/Fixora-delivery.gif',save_all=True,append_images=frames[1:],duration=42,loop=0)
