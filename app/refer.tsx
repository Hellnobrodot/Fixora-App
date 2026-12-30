import {useState,useEffect} from "react";
import {View,ScrollView,Text,TextInput,Share,Image,Pressable,StyleSheet} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useRouter} from "expo-router";
import {Ionicons} from "@expo/vector-icons";
import {supabase} from "../supabase";
export default function Refer(){
 const router=useRouter();
 const [info,set]=useState<{count:number,code:string,joined:boolean}>(),[value,type]=useState(""),[error,fail]=useState(""),[busy,wait]=useState(false);
 async function load(code?:string){
  wait(true);fail("");
  try{
   const {data,error}=await supabase.rpc("referral_info",{invitation:code||null});
   if(error)throw error;
   set(data);
  }catch{fail(code?"Check your invitation code. Only new verified accounts can join within seven days.":"Could not load invitations. Please retry.")}
  finally{wait(false)}
 }
 useEffect(()=>{void load()},[]);
 return <SafeAreaView style={{flex:1,backgroundColor:"white"}}><ScrollView contentContainerStyle={{padding:22,gap:18}}>
 <Pressable accessibilityLabel="Back" onPress={()=>router.back()}><Ionicons name="arrow-back" size={25}/></Pressable>
 <Image source={require("../assets/referral.gif")} style={{width:"100%",height:200,borderRadius:24}}/>
 <Text style={s.title}>Refer and earn</Text>
 <Text style={s.body}>Invite friends to Brelap. Invitations are tracked now. Cash rewards are currently unavailable.</Text>
 {info&&<><View style={{padding:20,backgroundColor:"#f1f6ff",borderRadius:20,gap:10}}><Text style={s.title}>{info.count} joined</Text><Text selectable>{info.code}</Text></View>
 <Pressable style={s.button} onPress={()=>Share.share({message:"Join me on Brelap. Enter this invitation code in Settings → Refer and earn within seven days of signing up: "+info.code})}><Text style={s.white}>Share invitation</Text></Pressable>
 {info.joined?<Text style={s.body}>Invitation accepted</Text>:<><TextInput placeholder="Enter a friend’s code" value={value} onChangeText={type} autoCapitalize="none" style={{backgroundColor:"#f5f6fa",padding:16,borderRadius:14}}/><Pressable disabled={!value.trim()||busy} onPress={()=>load(value.trim())}><Text style={{color:"#1764d8"}}>Apply code</Text></Pressable></>}</>}
 {!!error&&<Pressable onPress={()=>load()}><Text style={s.body}>{error}</Text></Pressable>}
 </ScrollView></SafeAreaView>
}
const s=StyleSheet.create({title:{fontSize:24,fontWeight:"700"},body:{fontSize:15,lineHeight:23,color:"#46536b"},button:{backgroundColor:"#247af5",alignItems:"center",padding:16,borderRadius:24},white:{color:"white",fontWeight:"600"}})
