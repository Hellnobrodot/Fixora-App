import React from "react";
import {Text,View} from "react-native";
import {Pressable} from "./TouchFeedback";
export class ContentBoundary extends React.Component<React.PropsWithChildren<{label:string;close?:()=>void}>,{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error:Error){console.warn(this.props.label,error.name)}
 render(){if(!this.state.failed)return this.props.children;
 return <View style={{padding:16,backgroundColor:"white",borderRadius:12,alignItems:"center"}}>
 <Text>Couldn’t display {this.props.label}.</Text>
 <Pressable style={{padding:12}} onPress={()=>this.setState({failed:false})}><Text style={{color:"#216ae0"}}>Try again</Text></Pressable>
 {this.props.close&&<Pressable onPress={this.props.close}><Text>Back</Text></Pressable>}
 </View>}
}
