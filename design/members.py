"""New poses for the Fixora courier. Reuse the source character's face and hair."""
from pathlib import Path
exec(Path('design/empty.py').read_text().split('for mode in')[0])
modes=['blocked','followers','following','orders','learning','alerts','repair','posts','shop','services','classes','requests','search','manage']
for n,mode in enumerate(modes):
 layers=[]
 shirt=['2768F6','FF6644','7649DB','10AB89','FEBC38','EC4466','2546B9'][n%7]
 pants=[B,'213B87','F54B24','196551'][n%4]
 layer('Stage',[oval(600,411,751,618,['E7F1FF','FFF2DB','E3F8F1','F0EAFF'][n%4]),oval(607,734,915,23,'C8DCFA')])
 layer('Accent',[oval(180,405,42,42,sun),rect(300,187,78,17,shirt,8),rect(300,187,17,78,shirt,8),oval(966,201,35,35,R)],12,-28)
 # Keep the courier's head shapes in the same coordinate system.
 head=copy.deepcopy(next(l for l in actor['layers'] if l['nm']=='Rider'))
 head['shapes']=head['shapes'][1:-1]
 layer('Legs',[P('M524 340L660 330L657 506L714 680L649 692L562 492L524 430Z',pants),P('M513 334L625 354L543 520L477 685L409 663L458 472Z',pants),P('M410 653L481 679L521 710Q530 734 485 724L378 704Z',B),P('M642 680L713 671L774 706Q788 725 762 726L648 725Z',B)])
 layer('Jacket',[P('M492 349Q544 151 679 153Q754 182 643 371Z',shirt),line(507,328,653,349,9,W)],0,-8)
 layers.insert(0,head)
 marks('Smile',[('M740 116 Q751 127 748 110',B,4),('M685 126 L696 131',B,3)],-10)
 if n%2:layer('Hat',[P('M677 101Q691 32 753 72L790 81L764 92Z',shirt)],0,-10)
 if mode in ['learning','classes','posts','services','search','manage']:
  layer('Table',[rect(813,427,482,36,B,15),rect(1012,579,24,301,B,8),rect(614,579,24,301,B,8)])
  layer('Laptop',[P('M771 408L825 264H1032L978 409Z',blue),rect(818,400,319,16,'183471',6),oval(899,334,29,29,W)])
  layer('Typing',[P('M581 223Q611 196 645 228L627 343L746 375Q806 378 779 402L605 391Q542 378 581 223Z',F)],0,-18)
 else:
  layer('Raised arm',[P('M591 220Q620 190 655 219L660 291L787 232Q807 191 826 203Q856 231 817 259L665 369Q591 395 591 220Z',F)],0,-21)
 if mode=='blocked':
  layer('Shield',[P('M294 235L463 292Q488 526 294 608Q110 532 126 292Z',blue),oval(294,398,194,194,W),oval(294,398,152,152,R),line(240,344,348,452,26,W)],0,-39)
 elif mode in ['followers','following']:
  layer('Portrait',[oval(302,390,329,329,blue),oval(302,345,110,110,W),P('M194 475Q301 332 410 475Q302 555 194 475Z',W)],0,-18)
  layer('Connect',[oval(440,495,144,144,shirt)]+([rect(440,495,87,16,W,6),rect(440,495,16,87,W,6)] if mode=='followers' else [line(403,492,430,520,16,W),line(425,520,480,464,16,W)]),-26,-34)
 elif mode=='alerts':
  layer('Bell',[oval(301,524,91,91,R),P('M146 490C230 459 121 220 301 220C481 220 372 459 458 490Z',sun),rect(301,493,324,37,B,14),oval(301,213,48,48,sun)],-19,-43)
 elif mode in ['orders','requests']:
  layer('Parcel',[rect(269,584,287,262,sun,16),rect(269,488,302,85,R,10),rect(269,507,60,122,W),rect(215,665,103,18,B,4)],0,-16)
  if mode=='requests':layer('Pin',[P('M263 396Q57 163 264 144Q470 164 263 396Z',blue),oval(264,242,72,72,W)],18,-55)
  else:marks('Receipt',[('M210 275L255 320L350 205','14A97E',29)],-23)
 elif mode=='shop':
  layer('Awning',[rect(295,460,276,333,W,17),rect(296,485,229,182,blue,12)]+[rect(169+i*62,310,63,140,R if i%2==0 else sun,24) for i in range(5)],0,-24)
 elif mode in ['repair','services']:
  layer('Tool',[P('M151 600L320 369Q291 238 414 235L361 315L417 357L472 282Q512 416 383 416L225 654Z',blue),oval(209,598,37,37,W)],-22,-32)
  if mode=='repair': layer('Phone',[rect(902,400,158,296,B,29),rect(902,396,136,256,sun,18),rect(903,283,62,13,B,6)],0,-21)
 elif mode=='search':
  layer('Find',[line(320,440,478,597,59,B),oval(270,370,291,291,blue),oval(270,370,211,211,W)],27,-38)
 elif mode in ['learning','classes']:
  layer('Book',[P('M106 301Q204 263 289 336Q375 267 465 297L461 558Q383 531 289 590Q207 537 108 570Z',blue),line(288,342,289,565,8,W)]+[rect(197,391+34*i,112,9,W,3) for i in range(3)],0,-19)
  if mode=='classes':layer('Play',[oval(367,262,159,159,R),path([[350,222],[350,302],[408,261]],W)],15,-29)
 else:
  layer('Page',[rect(284,405,277,361,W,20),rect(285,325,218,139,blue,16),oval(343,301,46,46,sun)]+[rect(278,442+42*i,191,16,B,7) for i in range(3)],0,-18)
  if mode=='posts':layer('Pencil',[line(288,521,472,291,41,sun),path([[271,508],[262,559],[306,535]],B)],-38,-15)
  else:layer('Clock',[oval(426,528,176,176,R),line(426,528,425,467,14,W),line(426,525,471,549,14,W)],0,-35)
 if n%3==1:
  for l in layers:
   l['ks']['s']=K([-100,100,100]);l['ks']['a']=K([1160,0,0])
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
