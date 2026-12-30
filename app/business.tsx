import { CardBackdrop } from "../components/CardBackdrop";
import { OrderPager, FilterRail, useSwipe } from "../components/OrderKit";
import { Pressable } from "../components/TouchFeedback";
import { useState, useCallback } from "react";
import { View, Text, TextInput, ScrollView } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import Svg, {
  Line,
  Circle,
  Polyline,
  Path,
  Text as Label,
} from "react-native-svg";
import { Page, ui, Btn } from "../components/OrderKit";
import { ProductThumb } from "../components/DeliveryHub";
import { supabase } from "../supabase";
import { useCachedRows } from "../data/screenCache";
import { cost, Art } from "../components/Offers";
const dots = require("../assets/landDots.json"); // Natural Earth, world-atlas 110m land
const nations = require("../assets/nations.json");
const ink = "#142235";
function Chart({
  values,
  months,
  unit,
}: {
  values: number[];
  months: Date[];
  unit: string;
}) {
  const [selected, pick] = useState(values.length - 1);
  const top = Math.max(...values, 1);
  const x = (i: number) => 12 + (276 * i) / (values.length - 1),
    y = (v: number) => 100 - (76 * v) / top;
  return (
    <View>
      <Text style={[ui.meta, { alignSelf: "flex-end" }]}>
        {months[selected]?.toLocaleString("en", {
          month: "long",
          year: "numeric",
        })}{" "}
        · {unit} {values[selected]?.toLocaleString()}
      </Text>
      <Svg
        width="100%"
        viewBox="0 0 300 130"
        style={{ aspectRatio: 300 / 130 }}
      >
        {[24, 62, 100].map((p) => (
          <Line
            key={p}
            x1={10}
            x2={289}
            y1={p}
            y2={p}
            stroke="#e8ebef"
            strokeDasharray="3 4"
          />
        ))}
        <Polyline
          points={values.map((v, i) => [x(i), y(v)].join(",")).join(" ")}
          stroke={ink}
          strokeWidth={1.65}
          fill="none"
        />
        {values.map((v, i) => (
          <Line
            key={i}
            x1={x(i)}
            x2={x(i)}
            y1={y(v)}
            y2={100}
            stroke={i === selected ? "#bac5d5" : "transparent"}
            strokeWidth={9}
          />
        ))}
        {values.map((v, i) => (
          <Circle
            key={i}
            cx={x(i)}
            cy={y(v)}
            r={i === selected ? 4 : 2.5}
            stroke={ink}
            fill={i === selected ? ink : "white"}
          />
        ))}
        {months.map((m, i) => (
          <Label
            key={i}
            x={x(i)}
            y={120}
            textAnchor="middle"
            fontSize={10}
            fill="#69778c"
          >
            {m
              .toLocaleString("en", { month: "short" })
              .slice(0, values.length === 12 ? 1 : 3)}
          </Label>
        ))}
        {values.map((v, i) => (
          <Line
            key={i}
            x1={x(i)}
            x2={x(i)}
            y1={0}
            y2={129}
            stroke="transparent"
            strokeWidth={280 / values.length}
            onPress={() => pick(i)}
          />
        ))}
      </Svg>
    </View>
  );
}
function Geography({ regions }: { regions: any[] }) {
  const counts: Record<string, number> = {};
  for (const r of regions)
    counts[r.country] = (counts[r.country] || 0) + Number(r.orders);
  const countries = Object.keys(counts).sort((a, b) => counts[b] - counts[a]),
    total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <View style={ui.card}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
      <Text style={ui.meta}>Orders by customer country</Text>
      <Text style={[ui.title, { fontSize: 25 }]}>{total.toLocaleString()}</Text>
      <Svg
        width="100%"
        style={{ aspectRatio: 360 / 150 }}
        viewBox="0 0 360 150"
      >
        <Path d={dots} stroke="#c9cdd2" strokeLinecap="round" strokeWidth={2} />
        {countries
          .filter((k) => nations[k])
          .slice(0, 5)
          .reverse()
          .map((k) => {
            const [, lat, lon] = nations[k];
            return (
              <Circle
                key={k}
                cx={180 + lon}
                cy={84 - lat}
                r={5 + (counts[k] / total) * 8}
                fill="#246afa"
                stroke="white"
                strokeWidth={2}
              />
            );
          })}
      </Svg>
      {!total && (
        <Text style={ui.meta}>Your first orders will appear here.</Text>
      )}
      {countries.map((k) => {
        const pct = (counts[k] / total) * 100;
        return (
          <View style={{ gap: 6 }} key={k}>
            <View style={ui.row}>
              <Text style={[ui.meta, { flex: 1 }]}>
                {nations[k]
                  ? String.fromCodePoint(
                      ...k.split("").map((c) => 127397 + c.charCodeAt(0)),
                    ) +
                    "  " +
                    nations[k][0]
                  : "Not specified"}
              </Text>
              <Text style={ui.meta}>
                {pct.toFixed(1)}% · {counts[k]} orders
              </Text>
            </View>
            <View style={{ backgroundColor: "#eff1f5", borderRadius: 6 }}>
              <View
                style={{
                  backgroundColor: ink,
                  borderRadius: 6,
                  height: 5,
                  width: (pct + "%") as any,
                }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}
type Sale = {
  channel: string;
  currency: string;
  day: string;
  amount: number;
  units: number;
  product: string;
};
export default function Business() {
  const { tab } = useLocalSearchParams<{ tab: string }>(),
    router = useRouter();
  const [channel, select] = useState(tab || "Shop"),
    [mode, show] = useState("Analytics"),
    [range, period] = useState(6),
    [open, toggle] = useState(false),
    [q, search] = useState(""),
    [error, warn] = useState(false),
    [currency, change] = useState("GHS");
  const [rows, set, cached, uid] = useCachedRows<any>("business-data");
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      let active = true;
      Promise.all([
        supabase.rpc("business_metrics"),
        supabase.rpc("product_interest", { op: "stats" }),
        supabase
          .from("products")
          .select(
            "id,name,image_urls,stock_quantity,is_active,price,currency,created_at",
          )
          .eq("seller_id", uid)
          .order("created_at", { ascending: false }),
        supabase.from("service_offers").select("*").eq("owner_id", uid),
      ]).then(([facts, interest, products, offers]) => {
        if (!active) return;
        warn(!!(facts.error || products.error || offers.error));
        if (facts.data && products.data && offers.data)
          set([
            {
              ...facts.data,
              interest: interest.data,
              products: products.data,
              offers: offers.data,
            },
          ]);
      });
      return () => {
        active = false;
      };
    }, [uid, set]),
  );
  const renderChannel = (channel: string) => {
    const repairs = channel === "Repairs",
      data = rows[0] || {},
      today = new Date(),
      months = Array.from(
        { length: range },
        (_, i) =>
          new Date(
            Date.UTC(
              today.getUTCFullYear(),
              today.getUTCMonth() - range + i + 1,
              1,
              12,
            ),
          ),
      );
    const keys = months.map((d) => d.toISOString().slice(0, 7));
    const currencies = Array.from(
      new Set<string>([
        ...(data.regions || [])
          .filter((x: any) => x.channel === channel)
          .map((x: any) => x.currency),
        ...(repairs
          ? ["GHS"]
          : (data.products || []).map((x: any) => x.currency)),
      ]),
    );
    const code = currencies.includes(currency)
      ? currency
      : currencies[0] || "GHS";
    const match = (r: Sale) =>
      r.channel === channel &&
      r.currency === code &&
      r.day.slice(0, 7) >= keys[0];
    const sales: Sale[] = (data.sales || []).filter(match),
      regions = (data.regions || []).filter(match);
    const sum = (a: Sale[], key: "units" | "amount") =>
      a.reduce((n, r) => n + Number(r[key]), 0);
    const series = (a: Sale[], key: "units" | "amount") =>
      keys.map((m) =>
        sum(
          a.filter((x) => x.day.startsWith(m)),
          key,
        ),
      );
    const productsFor = (filter: string) =>
      (repairs ? data.offers || [] : data.products || [])
        .filter(
          (p: any) =>
            (repairs || p.currency === code) &&
            (p.title || p.name).toLowerCase().includes(q.trim().toLowerCase()),
        )
        .map((p: any) => {
          const a = sales.filter((s) => s.product === p.id),
            units = sum(a, "units");
          const recent = (days: number) =>
            sum(
              a.filter(
                (s) => Date.parse(s.day) >= Date.now() - days * 86400000,
              ),
              "units",
            );
          return {
            ...p,
            units,
            values: series(a, "units"),
            growth: 2 * recent(7) - recent(14),
          };
        })
        .filter((p: any) =>
          filter === "Trending"
            ? p.growth > 0
            : filter === "Top selling"
              ? p.units > 0
              : filter === "New"
                ? Date.parse(p.created_at) > Date.now() - 2592000000
                : true,
        )
        .sort((a: any, b: any) =>
          filter === "Trending"
            ? b.growth - a.growth
            : filter === "Top selling"
              ? b.units - a.units
              : Date.parse(b.created_at) - Date.parse(a.created_at),
        );
    return (
      <>
        <View style={ui.wrap}>
          <Btn
            label="Analytics"
            light={mode !== "Analytics"}
            onPress={() => show("Analytics")}
          />
          <Btn
            label={repairs ? "Services" : "Products"}
            light={mode === "Analytics"}
            onPress={() => show("List")}
          />
          <Btn
            light
            label={range + " months ▾"}
            onPress={() => toggle(!open)}
          />
        </View>
        {open && (
          <View style={ui.card}><CardBackdrop radius={20} pattern="silk" strength={0.29} />
            {[3, 6, 12].map((n) => (
              <Btn
                light
                key={n}
                label={n + " months"}
                onPress={() => {
                  period(n);
                  toggle(false);
                }}
              />
            ))}
          </View>
        )}
        {currencies.length > 1 && (
          <View style={ui.wrap}>
            {currencies.map((c) => (
              <Btn
                label={c}
                light={c !== code}
                key={c}
                onPress={() => change(c)}
              />
            ))}
          </View>
        )}
        {error && <Text style={ui.meta}>Could not refresh your insights.</Text>}
        {!cached ? (
          <Text style={ui.meta}>Waiting for sales data…</Text>
        ) : mode === "Analytics" ? (
          <>
            <View style={ui.card}><CardBackdrop radius={20} pattern="orbit" strength={0.29} />
              <Text style={ui.meta}>
                {repairs
                  ? "Fixed repairs · quoted value"
                  : "Total sales · delivered items"}
              </Text>
              <Text style={[ui.title, { fontSize: 25 }]}>
                {code} {sum(sales, "amount").toFixed(2)}
              </Text>
              <Chart
                key={range}
                values={series(sales, "amount")}
                unit={code}
                months={months}
              />
              <Text style={ui.meta}>
                {sum(sales, "units")}{" "}
                {repairs ? "repairs with quotes" : "units sold"} · By order
                month, excluding cancelled and refunded orders. These figures do
                not represent payouts.
              </Text>
            </View>
            <Geography regions={regions} />
          </>
        ) : (
          <>
            <TextInput
              style={ui.field}
              placeholder={repairs ? "Search services" : "Search products"}
              value={q}
              onChangeText={search}
            />
            <ListingPages>
              {(filter) => {
                const products = productsFor(filter);
                return (
                  <View style={{ gap: 12 }}>
                    {filter === "Trending" && (
                      <Text style={ui.meta}>
                        Growth in units over the last 7 days compared with the
                        previous week.
                      </Text>
                    )}
                    {!products.length && (
                      <Text style={ui.meta}>No matching listings.</Text>
                    )}
                    {products.map((p: any) => (
                      <View style={ui.card} key={p.id}><CardBackdrop radius={20} pattern="ribbon" strength={0.18} />
                        <Pressable
                          style={ui.row}
                          onPress={() =>
                            router.push(
                              ((repairs
                                ? "/services-manage?id="
                                : "/product/") + p.id) as never,
                            )
                          }
                        >
                          {repairs ? (
                            <Art title={p.title} image={p.image} />
                          ) : (
                            <ProductThumb uri={p.image_urls?.[0]} />
                          )}
                          <View style={{ flex: 1 }}>
                            <Text style={ui.title}>{p.name || p.title}</Text>
                            <Text style={ui.meta}>
                              {repairs ? cost(p) : code + " " + p.price}
                            </Text>
                          </View>
                          <Text
                            style={[
                              ui.accent,
                              {
                                color:
                                  p.is_active === false ? "#787e8a" : "#087d50",
                              },
                            ]}
                          >
                            {p.is_active === false ? "Inactive" : "Active"}
                          </Text>
                        </Pressable>
                        <Text style={ui.meta}>
                          {p.units}{" "}
                          {repairs
                            ? "fixed"
                            : "sold · " + p.stock_quantity + " in stock"}
                        </Text>
                        {!repairs &&
                          data.interest
                            ?.filter((v: any) => v.id === p.id)
                            .map((v: any) => (
                              <Pressable
                                key={p.id}
                                onPress={() =>
                                  router.push(("/product/" + p.id) as never)
                                }
                              >
                                <Text style={ui.meta}>
                                  {v.views} views · {v.visitors} visitors ·{" "}
                                  {v.likes} likes
                                </Text>
                                {!!v.leads?.length && (
                                  <Text style={ui.accent}>
                                    Review private offers →
                                  </Text>
                                )}
                              </Pressable>
                            ))}
                        <Chart
                          key={range}
                          values={p.values}
                          months={months}
                          unit="Units"
                        />
                      </View>
                    ))}
                  </View>
                );
              }}
            </ListingPages>
          </>
        )}
      </>
    );
  };
  return (
    <Page
      title="Business insights"
      items={["Shop", "Repairs"]}
      value={channel}
      set={select}
    >
      {renderChannel}
    </Page>
  );
}
function ListingPages({
  children,
}: {
  children: (f: string) => React.ReactNode;
}) {
  const [filter, sort] = useState("All"),
    swipe = useSwipe(["All", "Top selling", "Trending", "New"], filter, sort);
  return (
    <>
      <FilterRail swipe={swipe} />
      <OrderPager inline swipe={swipe}>
        {children}
      </OrderPager>
    </>
  );
}
