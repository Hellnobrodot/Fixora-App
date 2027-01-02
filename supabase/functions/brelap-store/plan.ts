// Only grant access after a server-side RevenueCat lookup. Ignore test purchases.
export function activePlan(subscriber:any,now:number){
  for(const tier of ["Super","Premium","Plus"]){
    const entry=subscriber.entitlements?.["brelap_"+tier.toLowerCase()];
    const sub=subscriber.subscriptions?.[entry?.product_identifier];
    if(!sub||sub.is_sandbox!==false||sub.refunded_at||!["app_store","play_store"].includes(sub.store))continue;
    const until=Math.max(Date.parse(entry.expires_date)||0,Date.parse(entry.grace_period_expires_date)||0);
    if(until>now)return {plan:tier,until_at:new Date(until).toISOString()};
  }
  return {plan:null,until_at:null};
}
