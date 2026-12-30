const T=THREE, renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),scene=new T.Scene(),camera=new T.OrthographicCamera(-5,5,2.5,-2.5,.1,60)
renderer.setSize(600,300);camera.position.z=15
const metal=new T.ShaderMaterial({vertexShader:`
varying vec3 n,p;
void main(){ n=normalMatrix*normal;p=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(p,1.);}`,
fragmentShader:`varying vec3 n,p;
void main(){
 vec3 r=reflect(normalize(vec3(p.xy*.48,-9.)),normalize(n));
 float u=r.x*.76+r.y*.6;
 float f=.69+.18*sin(4.*u)+.08*cos(5.*r.y);
 f+=.27*smoothstep(.5,.91,cos(4.*u+1.3));
 f-=.27*smoothstep(.69,.96,cos(r.y*4.-1.));
 gl_FragColor=vec4(vec3(f*.96,f*.98,f*1.02+.035),1.);
}`})
const coin=new T.Group()
function add(g,m,x=0,y=0,z=0,parent=coin){const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o}
let points=[[0,-.11],[.83,-.11],[.87,-.12],[.91,-.16],[.96,-.16],[.99,-.14],[1,-.10],[1,.10],[.99,.14],[.96,.16],[.91,.16],[.87,.12],[.83,.11],[0,.11]]
const disk=add(new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),112),metal)
disk.rotation.x=Math.PI/2
for(let s of [-1,1]){
 let group=new T.Group();coin.add(group);group.rotation.y=s<0?Math.PI:0
 add(new T.TorusGeometry(.84,.016,10,96),metal,0,0,.118,group)
 let curve=new T.CatmullRomCurve3(Array.from({length:41},(_,i)=>{let a=.74+i*(2*Math.PI-1.48)/40;return new T.Vector3(.38*Math.cos(a),.38*Math.sin(a),.148)}))
 add(new T.TubeGeometry(curve,72,.071,12,false),metal,0,0,0,group)
 add(new T.CapsuleGeometry(.047,1.04,6,14),metal,0,0,.144,group).rotation.z=-.21
}
const coins=Array.from({length:4},()=>{let o=coin.clone();scene.add(o);return o})
let ribbon,ring
function setup(i){
 scene.background=new T.Color([0xe7eff9,0xedeaff,0xe2f4f6][i])
 const pts=Array.from({length:80},(_,j)=>{let x=(j-40)/6;return new T.Vector3(x,i===0?-.95+.077*(x+1.4)**2:i===1?-.9+1.25*Math.sin(x*.54):1.1-.09*(x-1.5)**2,-1)})
 let mat=new T.ShaderMaterial({uniforms:{tint:{value:new T.Color([0x338dff,0x9482fc,0x35b4c2][i])}},vertexShader:'varying vec3 n;varying vec2 v;void main(){v=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform vec3 tint;varying vec3 n;varying vec2 v;void main(){
 float p=normalize(n).y*.48+.5;
 vec3 color=mix(tint*.55,vec3(1.),smoothstep(.03,.91,p+.25*sin(v.x*11.)));
 color+=.08*pow(max(0.,cos(320.*v.y)),3.)+.13*pow(max(0.,n.z),9.);
 gl_FragColor=vec4(color,1.);}`})
 ribbon=add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),120,.51,128,false),mat,0,0,0,scene)
 ring=add(new T.TorusGeometry(.32,.13,24,48),metal,-1.5,1.72,0,scene)
}
function draw(i,j){
 let a=j*Math.PI/20
 const positions=[[-.15,.28,1.38],[-3.3,-.56,.81],[3.3,.8,.86],[2.15,-1.94,.49]]
 coins.forEach((o,k)=>{
 let [x,y,size]=positions[k],t=a+k*2+i
 o.scale.setScalar(size)
 o.position.set(x+.24*Math.sin(t),y+.32*Math.cos(t),k===1?-2:1)
 o.rotation.set(.42*Math.sin(t)+.28+k*.16,a*(k%2?-1:1)+.25+i*.24,.32*Math.cos(t))
 })
 ring.rotation.set(a,.62,.4);ring.position.x=-1.9+.24*Math.cos(a)
 renderer.render(scene,camera);return renderer.domElement.toDataURL().split(',')[1]
}
