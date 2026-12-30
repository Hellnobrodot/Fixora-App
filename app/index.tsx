import RouteErrorFallback from "../components/RouteErrorFallback";
import {useEffect,useState} from "react";
import Storage from "@react-native-async-storage/async-storage";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Redirect } from "expo-router";
import { MainPager } from "../components/MainPager";
import { colors } from "../constants/theme";
import { useAuth } from "../data/AuthContext";

export default function Home() {
  const { session, loading } = useAuth();

  const [visited,setVisited]=useState<boolean|null>(null);
  useEffect(()=>{
    void Storage.getItem("fixora:onboarded").then(v=>setVisited(v==="1")).catch(()=>setVisited(false));
  },[]);
  useEffect(()=>{if(session)void Storage.setItem("fixora:onboarded","1").catch(()=>{})},[session?.user.id]);
  if (loading || (!session && visited===null)) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.blue} size="large" />
      </View>
    );
  }

  if (!session) {
    return <Redirect href={visited?"/sign-in":"/welcome"} />;
  }

  return <MainPager initial="home" />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },
});

export function ErrorBoundary({retry}:{retry:()=>void}){
 return <RouteErrorFallback title="Brelap" retry={retry}/>;
}
