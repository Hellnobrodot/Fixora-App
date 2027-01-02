import {currentAccount,read,save} from "./device";
import {inbox, threads} from "./chat";
import {messagePreview} from "./alerts";

// Only authenticated, recipient-scoped results or verified messages enter the encrypted
// cache. Never use an unverified push payload as a chat message.
export function cacheIncoming(user:string,row:any,text:string,noticeId?:string) {
  if(!user || currentAccount()!==user || !row?.id || !row.conversation_id ||
    !row.created_at || row.deleted_at || !text || text.startsWith("🔒")) return;
  if(noticeId){
    const routes=read<[string,string][]>("chat-alert-routes")||[];
    save("chat-alert-routes",[[noticeId,row.conversation_id],...routes.filter(([id])=>id!==noticeId).slice(0,49)],user);
  }
  const key=user+row.conversation_id;
  const previous=threads.get(key) || [];
  if(previous.some(m=>m.id===row.id))return;
  const message={...row,envelope:row.body,body:text,is_mine:false};
  const next=[...previous,message].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
  threads.set(key,next.slice(-500));
  const list=inbox.get(user);
  const summary=list?.find(s=>s.id===row.conversation_id);
  if(!list||!summary||summary.last_message?.id===row.id||
    Date.parse(summary.last_message?.created_at)>=Date.parse(row.created_at))return;
  const updated={...summary,last_message:{...message,body:messagePreview(text)},
    unread_count:Number(summary.unread_count||0)+1};
  inbox.set(user,[updated,...list.filter(s=>s!==summary)].sort((a,b)=>
    (Date.parse(b.last_message?.created_at)||0)-(Date.parse(a.last_message?.created_at)||0)));
}
