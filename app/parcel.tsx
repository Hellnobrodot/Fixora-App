import * as Picker from "expo-image-picker";
import {File} from "expo-file-system";
import {randomUUID} from "expo-crypto";
import {ContentSkeleton} from "../components/ContentSkeleton";
import {useCachedRows} from "../data/screenCache";
import { ShopContact } from "../components/ShopContact";
import { ParcelMap } from "../components/ParcelMap";
import { useParcels } from "../components/DeliveryHub";
import { useEffect, useState, useRef } from "react";
import {
  AppState,
  Alert,
  Text,
  TextInput,
  View,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import * as Location from "expo-location";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { Image } from "../components/DeviceImage";
import { IconButton } from "../components/IconButton";
import { Pressable, ScrollView } from "../components/TouchFeedback";
import { colors } from "../constants/theme";

type Parcel = {
  id: string;
  number: string;
  role: "seller" | "buyer" | "rider";
  buyer: string;
  shop: string;
  address: string;
  pickup?: string;
  rider?: string;
  code: string;
  status: string;
  payment: string;
  currency: string;
  total: number;
  items: { name: string; quantity: number; price: number; image?: string }[];
  events: { status: string; place: string; created_at: string }[];
  created_at: string;
};
const names: Record<string, string> = {
  placed: "Order placed",
  assigned: "Rider assigned",
  transit: "On the way",
  arrived: "Arrival reported",
  delivered: "Delivered",
  cancelled: "Order closed",
};
function Button({
  label,
  onPress,
  disabled = false,
  light = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  light?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        padding: 15,
        borderRadius: 18,
        backgroundColor: light ? "#edf4ff" : colors.blue,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text
        style={[
          s.title,
          { color: light ? colors.blue : "white", textAlign: "center" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function Package({
  x,
  refresh,
  riderId,
  sellerId,
}: {
  riderId?: string;
  sellerId?: string;
  x: Parcel;
  refresh: () => void;
}) {
  const {session}=useAuth();
  const [availability, setAvailability]=useState<"search"|"none"|"error">("search"),
    [photo,setPhoto]=useState(""),
    [place, setPlace] = useState(""),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [auto, share] = useState(false);
  const last = useRef(0);
  const seller = x.role === "seller",
    rider = x.role === "rider",
    assign = seller && x.status === "placed",
    travel = rider && x.status === "transit";
  useEffect(()=>{
    if(!assign)return;
    let live=true;
    setAvailability("search");
    void supabase.rpc("brelap_find_rider",{parcel_key:x.id}).then(({data,error})=>{
      if(!live)return;
      if(error)setAvailability("error");
      else if(data)refresh();
      else setAvailability("none");
    });
    return ()=>{live=false};
  },[x.id,assign]);
  async function choosePhoto(){
    try{
      const result=await Picker.launchImageLibraryAsync({mediaTypes:["images"],quality:0.8});
      if(!result.canceled)setPhoto(result.assets[0].uri);
    }catch{fail("Couldn’t open photos. Check photo access and try again.")}
  }
  async function move(action: string, location = place) {
    setBusy(true);
    fail("");
    try {
      let handle="";
      if(action==="receive"){
        if(!photo||!session)throw Error("Add a photo of the received package first.");
        const file=new File(photo);
        if(!file.size||file.size>10485760)throw Error("Choose a photo up to 10 MB.");
        handle=session.user.id+"/"+x.id+"/"+randomUUID();
        const {error}=await supabase.storage.from("parcel-receipts").upload(handle,await file.arrayBuffer(),{contentType:file.type||"image/jpeg"});
        if(error)throw error;
      }
      const { error } = await supabase.rpc("fixora_move", {
        parcel_key: x.id,
        action,
        place: location,
        handle,
      });
      if (error) throw error;
      setPlace("");

      refresh();
      return true;
    } catch (e: any) {
      fail(e.message || "Try again");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function permission() {
    if (!(await Location.requestForegroundPermissionsAsync()).granted)
      throw Error("Allow location access or enter a place manually.");
  }
  async function gps() {
    setBusy(true);
    fail("");
    try {
      await permission();
      const { coords: c } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setPlace(c.latitude.toFixed(5) + ", " + c.longitude.toFixed(5));
    } catch (e: any) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  useFocusEffect(useCallback(() => () => share(false), []));
  useEffect(() => {
    if (!auto || !travel) return;
    let alive = true,
      watch: Location.LocationSubscription | undefined,
      processing = false;
    (async () => {
      await permission();
      if (!alive) return;
      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          distanceInterval: 15,
          timeInterval: 10000,
        },
        async ({ coords }) => {
          if (!alive || processing || AppState.currentState !== "active")
            return;
          processing = true;
          try {
            if (Date.now() - last.current < 7500) return;
            last.current = Date.now();
            const { error } = await supabase.rpc("parcel_position", {
              parcel_key: x.id,
              lat: coords.latitude,
              lon: coords.longitude,
            });
            if (error) throw error;
            if (!alive)
              await supabase.rpc("parcel_position", {
                parcel_key: x.id,
                stop_share: true,
              });
          } catch {
            if (alive) fail("Location update failed. Check your connection.");
          } finally {
            processing = false;
          }
        },
      );
      if (!alive) sub.remove();
      else watch = sub;
    })().catch((e) => {
      if (alive) {
        share(false);
        fail(e.message);
      }
    });
    return () => {
      alive = false;
      watch?.remove();
      last.current = 0;
      void supabase
        .rpc("parcel_position", { parcel_key: x.id, stop_share: true })
        .then(() => {});
    };
  }, [auto, travel, x.id]);
  const events = [
    { status: "placed", created_at: x.created_at, place: "" },
    ...x.events,
  ];
  return (
    <View style={{ gap: 12 }}>
      <ParcelMap x={x} riderId={riderId} />
      {x.role === "buyer" && <ShopContact seller={sellerId} shop={x.shop} />}
      <View style={s.card}>
        <Text style={s.title}>@{x.buyer} placed this order</Text>
        {(x.items || []).map((item, i) => (
          <View key={i} style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{item.name}</Text>
              <Text style={s.text}>
                {item.quantity} × {x.currency} {Number(item.price).toFixed(2)}
              </Text>
            </View>
            {!!item.image && (
              <Image
                source={{ uri: item.image }}
                resizeMode="contain"
                style={{ width: 68, height: 68 }}
              />
            )}
          </View>
        ))}
        <Text style={s.title}>
          Items · {x.currency} {Number(x.total).toFixed(2)}
        </Text>
        <Text
          style={[
            s.text,
            { color: x.payment === "settled" ? "#147a56" : "#985308" },
          ]}
        >
          {x.payment === "test"
            ? "Test payment confirmed · No money transferred"
            : x.payment === "settled"
              ? "Payment settled"
              : "Payment unverified · Check before dispatch"}
        </Text>
        {!!x.rider && <Text style={s.text}>Rider · @{x.rider}</Text>}
        {!!x.pickup && (
          <Text selectable style={s.text}>
            Pickup · {x.pickup}
          </Text>
        )}
        <Text selectable style={s.text}>
          Deliver to · {x.address}
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.title}>Package progress</Text>
        {events.map((e, i) => (
          <View key={i} style={s.row}>
            <View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor:
                  i === events.length - 1 ? colors.blue : "#bdd5ff",
              }}
            />
            <View style={{ flex: 1 }}>
              <Text selectable style={s.title}>
                {names[e.status]}
                {e.place ? " · " + e.place : ""}
              </Text>
              <Text style={s.text}>
                {new Date(e.created_at).toLocaleString()}
              </Text>
            </View>
          </View>
        ))}
      </View>
      {assign&&<View style={s.card}>
        <Text style={s.title}>{availability==="search"?"Searching for riders…":availability==="none"?"No available riders":"Couldn’t check rider availability"}</Text>
        {availability==="search"?<ActivityIndicator/>:<>
          <Text style={s.text}>Send the package manually using your own courier. Mark it sent only after handoff.</Text>
          <Button disabled={busy} label="Package sent" onPress={()=>Alert.alert("Have you sent this package?","The buyer will be notified that it’s on the way.",[{text:"Cancel"},{text:"Confirm",onPress:()=>void move("send","")}])}/>
        </>}
      </View>}
      {seller&&!x.rider&&x.status==="transit"&&<Button disabled={busy} label="Report delivered" onPress={()=>Alert.alert("Has the package arrived?","The buyer still needs to confirm receipt with a photo.",[{text:"Cancel"},{text:"Report arrival",onPress:()=>void move("arrive","")}])}/>}
      {travel && (
        <View style={s.card}>
          <Text style={s.title}>Add a checkpoint</Text>
          <TextInput style={s.input} value={place} multiline placeholder="Current town or landmark" onChangeText={setPlace}/>
          <Button disabled={busy} light label="Use current GPS coordinates" onPress={()=>void gps()}/>
          <Text style={s.text}>The buyer and seller see each checkpoint. Automatic updates share town names only while this screen is open.</Text>
          <Button disabled={busy||!place.trim()} label="Post checkpoint" onPress={()=>void move("checkpoint")}/>
          {travel && (
            <Button
              light
              label={auto ? "Stop sharing location" : "Share live location"}
              onPress={() =>
                auto
                  ? share(false)
                  : Alert.alert(
                      "Share live location?",
                      "The buyer and seller can see your GPS position while this screen is open and the app is active. The last update expires after five minutes.",
                      [
                        { text: "Cancel" },
                        { text: "Share location", onPress: () => share(true) },
                      ],
                    )
              }
            />
          )}
        </View>
      )}
      {rider && x.status === "assigned" && (
        <Button
          disabled={busy}
          label="Confirm I collected the package"
          onPress={() => move("pickup")}
        />
      )}
      {travel && (
        <Button
          disabled={busy}
          label="I’ve arrived at the destination"
          onPress={() => move("arrive")}
        />
      )}
      {x.role==="buyer"&&["transit","arrived"].includes(x.status)&&<View style={s.card}>
        <Text style={s.title}>Confirm receipt</Text>
        <Text style={s.text}>Only confirm once you have the package. Add a photo of the item without address labels or personal details.</Text>
        {!!photo&&<Image source={{uri:photo}} style={{height:150,width:"100%",borderRadius:12}} resizeMode="contain"/>}
        <Button light disabled={busy} label={photo?"Change photo":"Add delivery photo"} onPress={()=>void choosePhoto()}/>
        <Button disabled={busy||!photo} label="Confirm I received the package" onPress={()=>Alert.alert("Confirm delivery?","This completes delivery for this package.",[{text:"Cancel"},{text:"I received it",onPress:()=>void move("receive","")}])}/>
      </View>}
      {!!error && <Text style={{ color: "#af2929" }}>{error}</Text>}
    </View>
  );
}
export default function ParcelScreen() {
  const { rows: inbox } = useParcels();
  const { id, parcel } = useLocalSearchParams<{
      id: string;
      parcel?: string;
    }>(),
    router = useRouter(),
    { session } = useAuth();
  const [savedRows, set, cached] = useCachedRows<Parcel>("parcel:"+id),
    [error, fail] = useState(""),
    [revision, bump] = useState(0);
  const rows=cached?savedRows:undefined;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function load() {
        if (!id || !session) return;
        const { data, error } = await supabase.rpc("fixora_parcels", {
          order_key: id,
        });
        if (!active) return;
        fail(error ? "Couldn’t refresh this package." : "");
        if (!error) set(data || []);
      }
      void load();
      const timer = setInterval(() => {
        if (AppState.currentState === "active") void load();
      }, 10000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [id, session?.user.id, revision]),
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f4f6fa" }}>
      <View style={[s.row, { paddingHorizontal: 16 }]}>
        <IconButton name="chevron-back" onPress={() => router.back()} />
        <Text style={s.title}>Track package</Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 56 }}
        >
          {!rows && !error && <ContentSkeleton kind="cards" count={2}/>}
          {!!error && <Text style={s.text}>{error}</Text>}
          {rows && !rows.some((x) => !parcel || parcel === x.id) && (
            <Text style={s.text}>Package unavailable for this account.</Text>
          )}
          {rows
            ?.filter((x) => !parcel || parcel === x.id)
            .map((x) => (
              <Package
                sellerId={inbox.find((p) => p.id === x.id)?.seller_id}
                riderId={inbox.find((p) => p.id === x.id)?.rider_id}
                key={x.id}
                x={x}
                refresh={() => bump((n) => n + 1)}
              />
            ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    paddingVertical: 7,
  },
  title: { fontSize: 15, fontFamily: "JakartaBold", color: colors.ink },
  text: {
    color: "#53617a",
    lineHeight: 21,
    fontSize: 14,
    fontFamily: "Jakarta",
  },
  card: { padding: 18, borderRadius: 21, backgroundColor: "white", gap: 12 },
  input: {
    padding: 14,
    backgroundColor: "#f1f4f9",
    borderRadius: 13,
    fontSize: 15,
    color: colors.ink,
  },
});
