import { CardBackdrop } from "../components/CardBackdrop";
import { Pressable } from "../components/TouchFeedback";
import { useState } from "react";
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { Page, Btn, Help, ui, CopyId } from "../components/OrderKit";
import {
  useParcels,
  labels,
  Progress,
  ProductThumb,
} from "../components/DeliveryHub";
import { orderGroup } from "../data/orderStage";
export default function VendorOrders() {
  const { rows, failed, loading } = useParcels(),
    [value, set] = useState("All"),
    router = useRouter();
  const pageRows = (value: string) =>
    rows.filter(
      (x) =>
        x.role === "seller" &&
        (value === "All" || orderGroup(x.status) === value),
    );
  return (
    <Page
      title="Vendor orders"
      items={["All", "In progress", "Delivered", "Closed"]}
      value={value}
      set={set}
    >
      {(value: string) => {
        const list = pageRows(value);
        return (
          <>
            <Btn
              label="Service requests"
              light
              onPress={() => router.push("/repair-orders?work=1" as never)}
            />
            {failed && <Text style={ui.meta}>Could not refresh orders.</Text>}
            {!list.length && (
              <Text style={ui.meta}>
                {loading ? "Loading orders…" : "No orders in this view"}
              </Text>
            )}
            {list.map((x) => (
              <View style={ui.card} key={x.id}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
                <Pressable
                  style={{ gap: 10 }}
                  onPress={() =>
                    router.push(
                      ("/parcel?id=" + x.order_id + "&parcel=" + x.id) as never,
                    )
                  }
                >
                  <Text style={ui.accent}>
                    {labels[x.status]} · {x.number} →
                  </Text>
                  {x.items?.map((p, i) => (
                    <View key={i} style={ui.row}>
                      <ProductThumb uri={p.image} />
                      <Text style={[ui.title, { flex: 1 }]}>
                        {p.quantity} × {p.name}
                      </Text>
                    </View>
                  ))}
                  <Progress stage={x.status} />
                </Pressable>
                <CopyId value={x.code} />
                <Help id={x.order_id} />
              </View>
            ))}
          </>
        );
      }}
    </Page>
  );
}
