import {storeEnabled,membershipPackages,restoreMembership,purchaseMembership} from "../data/membershipStore";
import { useState,useEffect } from "react";
import { Text, View, Alert } from "react-native";
import { CheckCircle2 } from "lucide-react-native";
import { Badges } from "../components/BusinessCards";
import { Page, Btn, ui } from "../components/OrderKit";
import { Pressable } from "../components/TouchFeedback";
import { supabase } from "../supabase";
import { useRouter } from "expo-router";
export default function Membership() {
  const [plan, pick] = useState(0),
    [cycle, select] = useState(1),
    [busy, set] = useState(false),
    router = useRouter();
  const names = ["Plus", "Premium", "Super"],
    periods = ["Weekly", "Monthly", "Yearly"],
    monthly = [50, 80, 120][plan],
    prices = [monthly * 0.3, monthly, monthly * 9.6];
  const [packages,update]=useState<Awaited<ReturnType<typeof membershipPackages>>>([]);
  useEffect(()=>{if(storeEnabled)void membershipPackages().then(update).catch(()=>{})},[]);
  const offer=(i:number)=>packages.find(p=>p.identifier===("brelap_"+names[plan]+"_"+periods[i]).toLowerCase());
  const current=offer(cycle);
  async function checkout(restore=false){
    if(busy)return;
    set(true);
    try{
      const entitlements=restore?await restoreMembership():await purchaseMembership(current!.identifier);
      Alert.alert(Object.keys(entitlements).length?"Store membership found":"No active membership","Membership benefits are applied after server verification.");
    }catch(e:any){if(!e?.userCancelled)Alert.alert("Store unavailable","Please try again later.")}
    finally{set(false)}
  }
  async function quote() {
    set(true);
    try {
      const { data, error } = await supabase.rpc("plan_quote", {
        plan: names[plan],
        cycle: periods[cycle],
      });
      if (error || data !== prices[cycle]) throw Error();
      Alert.alert(
        "Payment paused",
        names[plan] +
          " · GH₵" +
          data +
          " · " +
          periods[cycle] +
          ". No charge or subscription until checkout is available.",
      );
    } catch {
      Alert.alert("Couldn’t confirm price", "Please try again online.");
    } finally {
      set(false);
    }
  }
  return (
    <Page title="Brelap membership">
      <View
        style={{
          backgroundColor: "#eff5ff",
          borderRadius: 28,
          padding: 18,
          gap: 15,
        }}
      >
        <View style={{ alignItems: "center" }}>
          <Text style={ui.title}>Upgrade to {names[plan]}</Text>
          <Badges large />
        </View>
        <View style={ui.row}>
          {names.map((n, i) => (
            <Pressable
              key={n}
              onPress={() => pick(i)}
              style={{
                flex: 1,
                paddingVertical: 13,
                borderRadius: 24,
                backgroundColor: i === plan ? "#1466ee" : "white",
              }}
            >
              <Text
                style={{
                  textAlign: "center",
                  fontFamily: "JakartaBold",
                  color: i === plan ? "white" : "#162c54",
                }}
              >
                {n}
              </Text>
            </Pressable>
          ))}
        </View>
        {[
          "Blue membership badge while active",
          ["Extra", "Higher", "Highest"][plan] +
            " priority among comparable posts, replies and products",
          "Creator earnings after eligibility and approval",
        ].map((t) => (
          <View key={t} style={ui.row}>
            <CheckCircle2 color="#1466ee" size={22} />
            <Text style={{ flex: 1, fontFamily: "JakartaSemi" }}>{t}</Text>
          </View>
        ))}
        <Text style={ui.meta}>
          Gold requires a separate identity review. Placement and earnings are
          never guaranteed.
        </Text>
        {periods.map((p, i) => (
          <Pressable
            key={p}
            onPress={() => select(i)}
            style={[
              ui.row,
              {
                borderRadius: 18,
                borderWidth: 1.5,
                borderColor: i === cycle ? "#166cff" : "#dae2f1",
                padding: 16,
                backgroundColor: "white",
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={ui.accent}>{p}</Text>
              {i === 2 && (
                <Text style={ui.meta}>
                  Save 20% · GH₵{monthly * 12 - prices[i]} off
                </Text>
              )}
            </View>
            <Text style={ui.title}>{offer(i)?.product.priceString||"GH₵"+prices[i]}</Text>
          </Pressable>
        ))}
        <Btn
          label={busy ? "Checking…" : current?"Subscribe · "+current.product.priceString:"Review payment · GH₵" + prices[cycle]}
          onPress={() => {
            if (!busy) void (current?checkout():quote());
          }}
        />
        {storeEnabled&&<Btn light label="Restore purchases" onPress={()=>void checkout(true)}/>}
        <Btn
          light
          label="Check earnings eligibility"
          onPress={() => router.push("/studio?page=Monetization" as never)}
        />
      </View>
    </Page>
  );
}
