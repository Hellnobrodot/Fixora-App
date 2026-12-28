"""Reuse the courier's exact character layers for the different empty states."""
from pathlib import Path
import copy
source=Path('design/rider.py').read_text()
exec(source[:source.index("layer('Road shadow'")])
actor=json.loads((dst/'delivery.json').read_text())
out=Path("assets/scenes")
out.mkdir(exist_ok=True)
blue='2468FF';sun='FFBC31'
for mode in ['basket','chat','offline','saved']:
 layers=[]
 layer('Ground',[oval(579,739,972,30,'D6E7FF'),oval(600,411,730,617,'ECF4FF')])
 layer('Bench',[rect(530,425,382,44,blue,22),rect(503,582,43,287,blue,12),rect(647,582,43,287,blue,12),rect(391,725,251,13,B,5)])
 layer('Plant',[P('M289 599Q65 446 128 386Q195 356 289 599Z',blue),P('M287 605Q213 268 310 282Q392 314 287 605Z','18A873'),P('M283 601Q349 395 422 422Q469 470 283 601Z','69ACFF')],-11,-7)
 layer('Pot',[P('M199 569H382L352 732H231Z',sun),rect(288,576,208,38,R,12)])
 layer('Handset',[rect(845,255,50,132,B,12),rect(847,248,39,100,blue,8),oval(845,307,9,9,W)],0,-9)
 layers=[copy.deepcopy(l) for l in actor['layers'] if l['nm'] in ['Shoes','Rider','Seams','Throttle','Glove']]+layers
 if mode=='basket':
  marks('Handle',[('M852 560C845 379 989 379 981 560',B,20)],-14)
  layer('Bag',[P('M812 510H1034L1060 735H789Z',blue),P('M809 513L790 735H850Z','1341AB'),rect(943,610,88,20,W,9),rect(943,610,20,88,W,9)],0,-14)
 if mode=='offline':
  marks('Network',[('M827 94Q948 5 1074 94',blue,29),('M875 145Q950 87 1028 145',blue,29)],-16)
  layer('Signal',[oval(951,201,23,23,blue),line(884,33,1030,235,25,R)],0,-16)
 if mode=='chat':
  layer('Message',[rect(979,118,255,145,blue,64),path([[900,170],[887,226],[955,162]],blue)],0,-14)
  for i in range(3): layer('Typing',[oval(921+i*57,120,26,26,W)],0,-12-i*9)
 if mode=='saved':
  layer('Book',[rect(928,636,264,80,R,22),rect(951,637,231,42,W,18),rect(928,712,298,58,blue,14)],0,-9)
  layer('Bookmark',[P('M913 51H1033V239L976 191L913 239Z',R),oval(973,102,26,26,W)],-9,-22)
 for i,l in enumerate(layers):
  l['ind']=i+1
  for k in l['ks'].values():
   if k['a']:k['k'][-1]={'t':k['k'][-1]['t']}
 file=dst/(mode+'.json')
 file.write_text(json.dumps({**actor,'nm':mode,'layers':layers},separators=(',',':')))
 lot=LottieAnimation.from_file(str(file.resolve()))
 sheet=Image.new('RGBA',(1160,600))
 for n in range(12):
  a=lot.render_pillow_frame(round(n*30/12),width=290,height=200)
  a=Image.frombytes("RGBa",a.size,a.tobytes()).convert("RGBA")
  sheet.paste(a,(n%4*290,n//4*200))
  if n==0:a.save('/tmp/'+mode+'.png')
 sheet.save(out/(mode+'.webp'),quality=91)
