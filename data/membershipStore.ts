import {NativeModules,Platform} from "react-native";
import {supabase} from "../supabase";
const key=Platform.OS==="android"?process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY:process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
export const storeEnabled=Boolean(key&&NativeModules.RNPurchases&&
  (Platform.OS==="android"?key.startsWith("goog_"):Platform.OS==="ios"&&key.startsWith("appl_")));
async function account(){
  const user=(await supabase.auth.getSession()).data.session?.user.id;
  if(!user||!key||!storeEnabled)throw Error("Store unavailable");
  const store:typeof import("react-native-purchases").default=require("react-native-purchases").default;
  if(!(await store.isConfigured()))store.configure({apiKey:key,appUserID:user});
  else if(await store.getAppUserID()!==user)await store.logIn(user);
  return store;
}
export async function membershipPackages(){
  const store=await account();
  return (await store.getOfferings()).current?.availablePackages||[];
}
export async function restoreMembership(){
  return (await (await account()).restorePurchases()).entitlements.active;
}
export async function purchaseMembership(id:string){
  const store=await account();
  const pkg=(await store.getOfferings()).current?.availablePackages.find(p=>p.identifier===id);
  if(!pkg)throw Error("Plan unavailable");
  return (await store.purchasePackage(pkg)).customerInfo.entitlements.active;
}
