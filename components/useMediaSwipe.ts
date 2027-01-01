import {useRef} from "react";
import type {NativeScrollEvent,NativeSyntheticEvent} from "react-native";
import {shortSwipe} from "../data/mediaSwipe";

export function useMediaSwipe(axis:"x"|"y",count:number){
  const start=useRef(0);
  const ref=useRef<any>(null);
  type Event=NativeSyntheticEvent<NativeScrollEvent>;
  return {
    ref,
    onScrollBeginDrag:(e:Event)=>{start.current=e.nativeEvent.contentOffset[axis]},
    onScrollEndDrag:(e:Event)=>{
      const {contentOffset,layoutMeasurement}=e.nativeEvent;
      const offset=shortSwipe(start.current,contentOffset[axis],axis==="x"?layoutMeasurement.width:layoutMeasurement.height,count);
      if(offset===undefined)return;
      const origin=start.current;
      requestAnimationFrame(()=>{
        if(start.current!==origin)return;
        if(axis==="y")ref.current?.scrollToOffset({offset,animated:true});
        else ref.current?.scrollTo({x:offset,animated:true});
      });
    }
  };
}
