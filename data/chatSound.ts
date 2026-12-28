import Storage from "@react-native-async-storage/async-storage";
import {createAudioPlayer} from "expo-audio";
export const soundKey=(uid:string)=>"sent-sound:"+uid;
let player:ReturnType<typeof createAudioPlayer>|undefined;
export async function sentSound(uid:string){
 try{
 if(await Storage.getItem(soundKey(uid))==="off")return;
 if(!player){player=createAudioPlayer(require("../assets/chat-pop.wav"));player.volume=.52}
 else await player.seekTo(0);
 player.play();
 }catch{ /* Audio must never turn a successful send into a retry. */ }
}
