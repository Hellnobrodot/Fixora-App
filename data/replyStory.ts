import {storedStories,listStories} from "./fixoraRepository";
import {currentAccount,onAccount} from "./device";

type Target={id:string;caption:string};
const requests=new Map<string,ReturnType<typeof listStories>>();
onAccount(()=>requests.clear());
export function matchStory(rows:any[],owner:string,target:Target,stamp:string){
  const matches=rows.filter(s=>s.author_id===owner &&
    (s.expires_at?Date.parse(s.expires_at)>Date.now():Date.parse(s.created_at)+86400000>Date.now()) &&
    (target.id?s.id===target.id:target.caption && s.caption===target.caption && Date.parse(s.created_at)<=Date.parse(stamp)));
  return matches.length===1?matches[0]:undefined;
}
export function cachedStory(owner:string,target:Target,stamp:string){
  if(!owner)return;
  return matchStory(storedStories(owner),owner,target,stamp) || matchStory(storedStories(),owner,target,stamp);
}
export async function resolveStory(owner:string,target:Target,stamp:string){
  if(!owner)return;
  const uid=currentAccount();
  const cached=cachedStory(owner,target,stamp);
  if(cached)return cached;
  let req=requests.get(owner);
  if(!req){
    req=listStories(owner).finally(()=>{if(requests.get(owner)===req)requests.delete(owner)});
    requests.set(owner,req);
  }
  const rows=await req;
  if(uid===currentAccount())return matchStory(rows,owner,target,stamp);
}
