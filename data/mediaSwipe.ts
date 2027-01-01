// Only assist short drags. Native paging handles full swipes and overscroll.
export function shortSwipe(start:number,end:number,size:number,count:number){
  const delta=end-start;
  if(size<=0 || Math.abs(delta)<Math.min(40,size*.1) || Math.abs(delta)>=size*.5)return;
  const page=Math.round(start/size);
  if(Math.abs(start-page*size)>8)return;
  const next=page+Math.sign(delta);
  if(next>=0 && next<count)return next*size;
}
