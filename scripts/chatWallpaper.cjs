// Pre-render the existing Lucide chat pattern once, outside React Native.
const fs = require("node:fs");
const sharp = require("sharp");
const names = "wrench cpu cable hammer plug settings laptop bot sparkles message-circle camera watch smartphone headphones battery-charging".split(" ");
const icons = names.map(name => {
  const src = fs.readFileSync("node_modules/lucide-react-native/dist/cjs/icons/"+name+".js","utf8");
  const module = {};
  new Function("module","require",src)(module,()=> (_,nodes)=>nodes);
  return module.exports.map(([tag,attrs])=>"<"+tag+" "+Object.entries(attrs)
    .filter(([k])=>k!=="key").map(([k,v])=>k+'="'+v+'"').join(" ")+"/>").join("");
});
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 384 384" fill="none" stroke="#e6dfd3" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round">';
for (let y=0;y<8;y++) for(let x=-1;x<=8;x++){
  const i=(x+8)%8;
  const size=25+((i+y*3)%5)*5;
  svg+='<g transform="translate('+(x*48+(y%2?8:32))+' '+(y*48+24)+') rotate('+((i*31+y*47)%95-45)+') scale('+size/24+') translate(-12 -12)">'+icons[(i*7+y*4+i*y)%icons.length]+'</g>';
}
sharp(Buffer.from(svg+"</svg>")).png({palette:true}).toFile("assets/chat-pattern@2x.png");
