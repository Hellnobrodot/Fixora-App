// 480 × 256 email stage. Draw poses independently for every frame.
function frame(key,n){
 const t=n*Math.PI/15,w=Math.sin(t),v=Math.cos(t),c=canvas.getContext('2d'),ink='#16143b',blue='#2952f4',lime='#e4fe47',pink='#ff74bd',yellow='#ffe351',green='#1ab66e'
 const path=(d,color,s=0)=>{let p=new Path2D(d);c.fillStyle=color;c.fill(p);if(s){c.lineWidth=s;c.strokeStyle=ink;c.stroke(p)}}
 function box(x,y,a,b,r,color,s=0){c.beginPath();c.roundRect(x,y,a,b,r);c.fillStyle=color;c.fill();if(s){c.lineWidth=s;c.strokeStyle=ink;c.stroke()}}
 function ball(x,y,r,color){box(x-r,y-r,r*2,r*2,r,color)}
 function group(x,y,angle,body){c.save();c.translate(x,y);c.rotate(angle);body();c.restore()}
 const bg={privacy:'#a7ed40',mail:'#5848ef',login:'#151046',invite:'#241c69',friends:'#ff89b1',parcel:'#60e4cc',sale:'#b99cff',study:'#4a57f5',money:'#ccdefa',chat:'#38c8fc',shield:'#ffc851',heart:'#fc97d3',lesson:'#7be4af'}[key]||'#6059ed'
 const grad=c.createLinearGradient(0,0,0,256);grad.addColorStop(0,bg);grad.addColorStop(1,key==='login'||key==='invite'?'#3489ff':'#ffffff55')
 c.fillStyle=bg;c.fillRect(0,0,480,256);c.fillStyle=grad;c.fillRect(0,0,480,256)
 function hand(x,y,col,a=0){group(x,y,a,()=>path('M-23 17 Q-32 1 -20 -13 Q-9 -28 8 -20 Q26 -13 22 6 Q18 17 9 10 Q4 21 -6 13 Q-12 23 -23 17Z',col,3))}
 function person(x,y,kind,dir=1,pose=''){
 group(x,y+4*w,0,()=>{
 c.scale(dir,1)
 let col=[blue,green,pink,yellow,blue][kind]
 if(kind===0)path('M-108 108 Q-118 42 -73 -22 Q0 -132 71 -23 Q119 40 106 108Z',lime)
 if(kind===1){path('M-70 10 L-88 -44 Q-60 -43 -38 -24 L42 -24 Q56 -44 87 -43 L71 13Z',green)}
 if(kind===4)path('M-78 -4 Q-61 -85 23 -52 L88 -12Z',pink)
 box(-77,-35,154,170,[76,76,28,28],col)
 if(kind===0)box(-77,-24,154,81,45,ink),box(-63,-23,133,76,41,blue)
 if(kind===3){box(-54,-60,87,44,21,'#097b51');box(-69,-42,117,23,13,green)}
 if(kind===4)group(-6,-25,-.27,()=>box(-80,-8,179,17,9,'#ee5595'))
 for(let i of [-1,1]){
 let a=9+29*i
 box(a-16,-3,32,7,5,ink)
 let h=1-Math.pow(Math.max(0,Math.cos(t+kind)),30)
 box(a-16,12,33,2+19*h,13,'white')
 ball(a+6+3*w,19,5*h,ink)
 if(kind===2)box(a-26,-3,52,48,24,'#ffffff25',4)
 }
 if(kind===2)box(6,16,7,4,2,ink)
 if(pose==='cover'){
 let z=Math.min(1,Math.max(0,1.4*v+.65))
 for(let i of [-1,1]){let a=i*(59-30*z),b=75-56*z;group(a,b,i*.3,()=>{box(-22,0,44,96,21,blue,3);hand(0,0,blue)})}
 }else{
 if(kind!==0)path('M-10 41 Q5 48 28 39 Q16 77 -10 41',ink)
 if(pose==='wave'){group(-62,92,-.53+w*.31,()=>{box(-20,-92,40,99,19,col,3);hand(0,-90,col)})}
 }
 })
 }
 function laptop(x,y){group(x,y,0,()=>{path('M-99 0 L-82 -83 Q-81 -89 -73 -89 H84 Q96 -89 94 -77 L78 0Z','#33305b',4);box(-117,-4,209,11,6,'#8788e1',3);ball(4,-43,11,'#dbdcff')})}
 function envelope(x,y){group(x,y,.07*w,()=>{let h=46+12*v;box(-56,-h,112,71,8,'white',3);box(-38,16-h,59,6,3,blue);box(-38,29-h,74,6,3,'#b5c3fc');box(-70,-8,140,77,10,yellow,3);path('M-69 -6 L0 40 L69 -6 V60 Q68 68 59 68 H-59 Q-69 68 -69 60Z','#ffae39',3)})}
 function coin(x,y,r){group(x,y,w*.23,()=>{let metal=c.createLinearGradient(-r,-r,r,r);['#626898','#fff','#b2c4f9','#fff','#6781c3'].forEach((s,i)=>metal.addColorStop(i/4,s));ball(3,6,r,ink);ball(0,0,r,metal);ball(0,0,r*.79,'#4a61c9');c.fillStyle='white';c.font='bold '+r+'px Arial';c.textAlign='center';c.fillText('₵',0,r*.34)})}
 for(let i=0;i<14;i++)group((i*137+34)%480,24+(i*79)%203+9*Math.sin(t+i),.4*w,()=>{c.scale(.4+(i%4)/5,.4+(i%4)/5);path('M0 -12 Q1 0 9 0 Q0 1 0 12 Q-1 0 -9 0 Q0 -1 0 -12',i%3?'white':yellow)})
 if(key[0]==='@'){
 const j=+key.slice(1),r=j>>2,edge=[1,174,329,484,640],row=Math.floor(j/3)
 c.drawImage(sheet,418*(j%3)+3,edge[row]*1.96+3,411,(edge[row+1]-edge[row])*1.96-6,0,0,480,256)
 const [x,y]=[[185,199],[202,224],[218,190],[149,190],[237,76],[244,164],[262,172],[232,192],[247,202],[208,199],[292,53],[254,188]][j]
 c.drawImage(sparks,x-55,y-64,115,115)
 if(j===11){for(let i=0;i<3;i++)box(162+((n+i*10)%30)*5,200-26*Math.sin((n+i*10)%30*Math.PI/30),16,13,3,'white',1)}
 else if(j===4||j===10){for(let i=0;i<3;i++){c.beginPath();c.arc(x,y,18+(n+i*10)%30*1.65,3.8,5.65);c.strokeStyle='white';c.lineWidth=4;c.stroke()}}
 else {for(let i=0;i<5;i++)group(x,y,1.257*i+.2*w,()=>{let a=(n+i*6)%30;box(-2,-12-a,4,3+8*Math.sin(a*Math.PI/30),2,i%2?yellow:'white')})}
 }else if(key==='privacy'||key==='study'||key==='lesson'){
 person(226,93,key==='privacy'?0:2,1,key==='privacy'?'cover':'wave')
 box(0,221,480,35,0,'#ffcbc3');laptop(240,234)
 if(key==='privacy'){box(174,165,132,35,12,'white');for(let i=0;i<6;i++)ball(193+i*19,182,5,i<4+2*v?ink:'#d3d4ec')}
 if(key==='lesson')person(425,162,1,-1)
 }else if(key==='mail'||key==='chat'){person(165,111,key==='mail'?4:1,1,'wave');envelope(314,137+w*10)}
 else if(key==='friends'||key==='invite'||key==='heart'){
 person(115,134,1,1,'wave');person(387,126,3,-1,'wave');person(247,89,0)
 group(246,182+w*7,.13*w,()=>path('M0 46 C-118 -24 -24 -74 0 -26 C28 -76 115 -26 0 46',pink,4))
 }else if(key==='money'||key==='sale'){
 person(170,120,key==='sale'?3:2,1,'wave');coin(329,129+14*w,66);coin(425,60-8*w,25);coin(271,222-6*v,21)
 }else if(key==='parcel'){
 person(139,112,1,1,'wave');person(349,118,4,-1,'wave')
 group(245,177+w*6,0,()=>{box(-80,-52,160,111,7,'#ffb948',4);box(-18,-50,36,51,0,'#ffecb9');box(-66,17,54,28,2,'white');hand(-82,15,green);hand(82,15,blue)})
 }else{
 person(167,108,key==='login'?0:4,1,'wave')
 group(326,127+w*8,-.1,()=>{box(-36,-66,72,89,34,ink);box(-20,-49,40,61,20,bg);box(-62,-12,124,92,21,yellow,4);ball(0,23,13,ink);box(-5,23,10,36,6,ink)})
 }
 c.drawImage(sparks,327,5,137,137)
}
