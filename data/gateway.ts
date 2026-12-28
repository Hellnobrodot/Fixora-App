import {supabase} from "../supabase";
import {markets,momoSuffix} from "./paymentPreference";
export async function saveMomo(country:string,provider:string,rawPhone:string|null){
 const market=markets[country];
 if(rawPhone!==null&&(!market?.momo.includes(provider)||!momoSuffix(country,rawPhone)))throw Error("Check mobile money details.");
 const digits=rawPhone?.replace(/[ ()-]/g,"");
 const phone=digits?(digits.startsWith("+")?digits:"+"+market.dial+digits.replace(/^0/,"")):null;
 const {error}=await supabase.rpc("fixora_save_momo",{market:country,network:provider,number_text:phone});
 if(error)throw Error("Could not save your mobile money details. Try again.");
}
