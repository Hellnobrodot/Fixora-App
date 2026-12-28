import {Pressable,ScrollView} from "../../components/TouchFeedback";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { FilledIcon as Icon } from "../../components/FilledIcon";
import { WalletArt, Wash, ProviderIcon } from "../../components/WalletArt";
import { colors } from "../../constants/theme";
import {
  markets,
  momoSuffix,
  nations,
  PaymentMethod,
  usePreference,
} from "../../data/paymentPreference";
import { saveMomo } from "../../data/gateway";
import { useAuth } from "../../data/AuthContext";

const pages = {
  home: "Payment methods",
  country: "Payment country",
  add: "Add a method",
  bank: "Choose your bank",
  momo: "Choose a network",
  setup: "Mobile money",
  review: "Review method",
  details: "Method details",
  activity: "Transactions",
};
type Page = keyof typeof pages;
function Button({
  title,
  onPress,
  light = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  light?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        light && s.light,
        { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[s.bold, { color: light ? colors.ink : "white" }]}>
        {title}
      </Text>
    </Pressable>
  );
}
function Row({
  title,
  caption,
  onPress,
  active = false,
  mobile,
}: {
  title: string;
  caption?: string;
  onPress: () => void;
  active?: boolean;
  mobile?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        s.row,
        s.panel,
        active && { borderColor: colors.blue, borderWidth: 1 },
      ]}
    >
      {mobile !== undefined && <ProviderIcon name={title} mobile={mobile} />}
      <View style={{ flex: 1 }}>
        <Text style={s.bold}>{title}</Text>
        {!!caption && <Text style={s.sub}>{caption}</Text>}
      </View>
      <Icon
        name={active ? "checkmark-circle" : "chevron-forward"}
        color={active ? colors.blue : colors.muted}
        size={21}
      />
    </Pressable>
  );
}
const label = (item: PaymentMethod) =>
  item.kind === "bank"
    ? "Bank card"
    : item.last4
      ? "MoMo •••• " + item.last4
      : "Mobile money";
export default function Payments() {
  const wallet = usePreference();
  const { saved, country, selected } = wallet;
  const { session } = useAuth();
  const first = String(session?.user.user_metadata?.full_name || "")
    .trim()
    .split(" ")[0];
  const router = useRouter();
  const [page, go] = useState<Page>("home");
  const [busy, setBusy] = useState(false);
  const [query, search] = useState("");
  const [phone, setPhone] = useState("");
  const [item, pick] = useState<PaymentMethod>();
  const [hidden, hide] = useState(false);
  const width = Math.min(useWindowDimensions().width - 68, 355);
  const market = markets[country];
  const countryName = nations[country]?.[0];
  const welcome = !wallet.seen && page === "home";
  const back = useCallback(() => {
    if (busy) return;
    search("");
    if (page === "review") go(item?.kind === "bank" ? "bank" : "setup");
    else if (page === "setup") {
      setPhone("");
      go("momo");
    } else if (page === "home") router.back();
    else go("home");
  }, [page, busy, item, router]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back();
        return true;
      });
      return () => sub.remove();
    }, [back]),
  );
  async function persist(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      setPhone("");
      search("");
      pick(undefined);
      go("home");
    } catch {
      Alert.alert(
        "Couldn’t save changes",
        "Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function start() {
    if (!country) go("country");
    else persist(() => wallet.chooseCountry(country));
  }
  function open(kind: "bank" | "momo") {
    search("");
    setPhone("");
    go(kind);
  }
  const isDifferent = (x?: PaymentMethod) =>
    x?.provider !== item?.provider || x?.kind !== item?.kind;
  const suffix = momoSuffix(country, phone);
  const match = (name: string) =>
    name.toLowerCase().includes(query.trim().toLowerCase());
  const options =
    page === "country"
      ? Object.keys(nations)
          .filter(
            (code) => match(nations[code][0]) || code === query.toUpperCase(),
          )
          .sort((a, b) => nations[a][0].localeCompare(nations[b][0]))
      : page === "bank"
        ? (market?.banks || []).filter(match)
        : market?.momo || [];
  if (wallet.error || !wallet.ready)
    return (
      <SafeAreaView style={[s.safe, { justifyContent: "center", padding: 24 }]}>
        {wallet.error ? (
          <>
            <Text style={s.bold}>Unable to open payment methods</Text>
            <Button title="Go back" onPress={back} />
          </>
        ) : (
          <ActivityIndicator color={colors.blue} />
        )}
      </SafeAreaView>
    );
  if (welcome)
    return (
      <View style={{ flex: 1 }}>
        <Wash hero />
        <SafeAreaView style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={[
              s.body,
              {
                justifyContent: "space-between",
                backgroundColor: "transparent",
              },
            ]}
          >
            <View style={s.row}>
              <Text style={s.heading}>Fixora</Text>
              <Pressable
                disabled={busy}
                onPress={start}
                style={[s.panel, { paddingVertical: 9 }]}
              >
                <Text style={s.bold}>Skip</Text>
              </Pressable>
            </View>
            <WalletArt />
            <View style={{ gap: 14 }}>
              <Text style={[s.title, { textAlign: "center" }]}>
                Your cards and MoMo, all in one place
              </Text>
              <Text
                style={[s.sub, { textAlign: "center", paddingHorizontal: 16 }]}
              >
                Choose how you’d like to pay for devices and repairs on Fixora.
              </Text>
            </View>
            <View style={{ gap: 10 }}>
              <Button disabled={busy} title="Get started" onPress={start} />
              <Button
                light
                disabled={busy}
                title={countryName || "Choose country"}
                onPress={() => go("country")}
              />
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  return (
    <SafeAreaView style={s.safe}>
      <View style={[s.row, { paddingHorizontal: 20, paddingVertical: 12 }]}>
        <Pressable accessibilityLabel="Back" onPress={back} hitSlop={12}>
          <Icon name="arrow-back" size={25} />
        </Pressable>
        <Text style={s.bold}>{pages[page]}</Text>
        {page === "home" ? (
          <Pressable onPress={() => go("country")} hitSlop={10}>
            <Text style={s.link}>{country || "Country"} ⌄</Text>
          </Pressable>
        ) : (
          <View style={{ width: 25 }} />
        )}
      </View>
      {page === "country" ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12 }}>
          <Text style={s.sub}>
            Saved methods stay with their country. Changing this won’t change
            your profile.
          </Text>
          <TextInput
            style={s.input}
            placeholder="Search countries"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={search}
          />
          <FlatList
            data={options}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 10, paddingBottom: 20 }}
            keyExtractor={(code) => code}
            ListEmptyComponent={<Text style={s.sub}>No countries found.</Text>}
            renderItem={({ item: code }) => (
              <Row
                title={nations[code][0]}
                active={code === country}
                onPress={() => persist(() => wallet.chooseCountry(code))}
              />
            )}
          />
        </View>
      ) : (
        <ScrollView
          key={page}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.body}
        >
          {page === "home" && (
            <>
              <Text style={s.heading}>
                {first ? "Hello, " + first : "Your wallet"}
              </Text>
              <View style={s.panel}>
                <View style={s.row}>
                  <Text style={s.sub}>Your balance</Text>
                  <Pressable
                    accessibilityLabel={
                      hidden ? "Show balance" : "Hide balance"
                    }
                    hitSlop={12}
                    onPress={() => hide(!hidden)}
                  >
                    <Icon name={hidden ? "eye" : "eye-off"} size={21} />
                  </Pressable>
                </View>
                <Text style={s.title}>
                  {hidden ? "••••••" : (market?.currency || "") + " —"}
                </Text>
                <Text style={s.sub}>
                  Balance unavailable during testing. Orders remain unpaid.
                </Text>
                <Button
                  title="Add payment method"
                  onPress={() => go(country ? "add" : "country")}
                />
              </View>
              <View style={s.row}>
                <Text style={s.heading}>Your cards</Text>
                <Pressable onPress={() => go("country")}>
                  <Text numberOfLines={1} style={[s.link, { maxWidth: 130 }]}>
                    {countryName || "Choose country"} ⌄
                  </Text>
                </Pressable>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={width + 12}
                style={{ marginHorizontal: -20, flexGrow: 0 }}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
              >
                {(["bank", "momo"] as const).map((kind) => {
                  const mobile = kind === "momo",
                    entry = saved.find((x) => x.kind === kind);
                  return (
                    <Pressable
                      key={kind}
                      onPress={() => {
                        if (entry) {
                          pick(entry);
                          go("details");
                        } else if (country) open(kind);
                        else go("country");
                      }}
                      style={{
                        width,
                        aspectRatio: 1.7,
                        padding: 18,
                        overflow: "hidden",
                        borderRadius: 22,
                        justifyContent: "space-between",
                      }}
                    >
                      <Wash dark={mobile} />
                      <View style={s.row}>
                        <Text style={[s.heading, { color: "white" }]}>
                          Fixora
                        </Text>
                        <ProviderIcon mobile={mobile} name={entry?.provider} />
                      </View>
                      <View style={s.row}>
                        <View style={{ flex: 1 }}>
                          <Text style={[s.sub, { color: "white" }]}>
                            {entry
                              ? label(entry)
                              : mobile
                                ? "Mobile money"
                                : "Bank card"}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[s.bold, { color: "white" }]}
                          >
                            {entry?.provider ||
                              (mobile ? "Choose network" : "Choose bank")}
                          </Text>
                        </View>
                        <Text style={s.badge}>
                          {entry ? "Details" : "+ Add"}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {!!saved.length && <Text style={s.heading}>Saved methods</Text>}
              {saved.map((x, i) => (
                <Row
                  key={i}
                  mobile={x.kind === "momo"}
                  active={i === 0}
                  title={x.provider}
                  caption={label(x) + (i === 0 ? " · Default" : "")}
                  onPress={() => {
                    pick(x);
                    go("details");
                  }}
                />
              ))}
              <Row
                title="Transactions"
                caption="No payments yet"
                onPress={() => go("activity")}
              />
            </>
          )}
          {page === "activity" && (
            <View style={s.panel}>
              <Icon name="receipt" size={36} color={colors.blue} />
              <Text style={s.heading}>No payments yet</Text>
              <Text style={s.sub}>
                Payment processing is disabled. Unpaid orders don’t appear here.
              </Text>
            </View>
          )}
          {page === "add" && (
            <>
              <Row
                title="Bank card"
                caption="Choose your issuing bank"
                mobile={false}
                onPress={() => open("bank")}
              />
              <Row
                title="Mobile money"
                caption="Choose your network"
                mobile
                onPress={() => open("momo")}
              />
            </>
          )}
          {(page === "bank" || page === "momo") && (
            <>
              <Text style={s.sub}>{countryName}</Text>
              {page === "bank" && (
                <TextInput
                  style={s.input}
                  placeholder="Search banks"
                  placeholderTextColor={colors.muted}
                  value={query}
                  onChangeText={search}
                />
              )}
              {options.map((name) => (
                <Row
                  key={name}
                  title={name}
                  mobile={page === "momo"}
                  onPress={() => {
                    pick({
                      country,
                      kind: page === "bank" ? "bank" : "momo",
                      provider: name,
                    });
                    go(page === "bank" ? "review" : "setup");
                  }}
                />
              ))}
              {!options.length && (
                <Text style={s.sub}>
                  {query ? "No matches." : "No listed providers here yet."}
                </Text>
              )}
              {page === "bank" && (
                <Row
                  title="Other bank"
                  mobile={false}
                  onPress={() => {
                    pick({ country, kind: "bank", provider: "Other bank" });
                    go("review");
                  }}
                />
              )}
              {
                <Button
                  light
                  title="Change country"
                  onPress={() => {
                    search("");
                    go("country");
                  }}
                />
              }
            </>
          )}
          {page === "setup" && item && market && (
            <>
              <Text style={s.heading}>{item.provider}</Text>
              <Text style={s.sub}>
                Enter your {countryName} mobile money number in local format or
                with +{market.dial}. Never enter a PIN or verification code.
              </Text>
              <TextInput
                autoFocus
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                placeholder="Mobile number"
                placeholderTextColor={colors.muted}
                maxLength={20}
                style={s.input}
                value={phone}
                onChangeText={setPhone}
              />
              {!!phone && !suffix && (
                <Text style={s.sub}>
                  Use {market.digits} digits after +{market.dial}.
                </Text>
              )}
              <Button
                title="Review number"
                disabled={!suffix}
                onPress={() => {
                  pick({ ...item, last4: suffix });
                  go("review");
                }}
              />
            </>
          )}
          {(page === "review" || page === "details") && item && (
            <>
              <View style={s.panel}>
                <ProviderIcon
                  name={item.provider}
                  mobile={item.kind === "momo"}
                />
                <Text style={s.heading}>{item.provider}</Text>
                <Text style={s.bold}>{label(item)}</Text>
                <Text style={s.sub}>{countryName}</Text>
              </View>
              <Text style={s.sub}>
                {item.kind === "bank"
                  ? "Only your bank preference is saved. No card details are collected."
                  : page === "review"
                    ? "Your number will be sent to Fixora for saving. Only the last four digits are kept on this device. No payment will be requested."
                    : "No money will be requested during testing."}
              </Text>
              {page === "review" ? (
                <Button
                  title="Save as default"
                  disabled={busy}
                  onPress={() =>
                    persist(async () => {
                      if (item.kind === "momo")
                        await saveMomo(country, item.provider, phone);
                      await wallet.update([
                        item,
                        ...saved.filter(
                          (x) =>
                            x.provider !== item.provider ||
                            x.kind !== item.kind,
                        ),
                      ]);
                    })
                  }
                />
              ) : (
                <>
                  {isDifferent(selected) && (
                    <Button
                      title="Make default"
                      onPress={() =>
                        persist(() =>
                          wallet.update([item, ...saved.filter(isDifferent)]),
                        )
                      }
                    />
                  )}
                  {item.kind === "momo" && (
                    <Button
                      light
                      title="Update number"
                      onPress={() => {
                        setPhone("");
                        go("setup");
                      }}
                    />
                  )}
                  <Button
                    light
                    title="Remove payment method"
                    onPress={() =>
                      Alert.alert(
                        "Remove preference?",
                        item.kind==="momo"?"Remove the saved number and this preference?":"Remove this bank preference?",
                        [
                          { text: "Cancel" },
                          {
                            text: "Remove",
                            style: "destructive",
                            onPress: () =>
                              persist(async()=>{if(item.kind==="momo")await saveMomo(item.country,item.provider,null);await wallet.update(saved.filter(isDifferent))}),
                          },
                        ],
                      )
                    }
                  />
                </>
              )}
            </>
          )}
        </ScrollView>
      )}
      {busy && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "#ffffff99", justifyContent: "center" },
          ]}
        >
          <ActivityIndicator color={colors.blue} />
        </View>
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f5f7fb" },
  body: { padding: 20, gap: 16, flexGrow: 1, paddingBottom: 28 },
  panel: { backgroundColor: "white", padding: 18, borderRadius: 22, gap: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  title: {
    fontFamily: "JakartaBold",
    color: colors.ink,
    fontSize: 32,
    letterSpacing: -1,
  },
  heading: {
    fontFamily: "JakartaBold",
    color: colors.ink,
    fontSize: 21,
    letterSpacing: -0.6,
  },
  bold: { fontFamily: "JakartaBold", color: colors.ink, fontSize: 16 },
  sub: {
    fontFamily: "Jakarta",
    color: "#5f6879",
    fontSize: 14,
    lineHeight: 21,
  },
  link: { fontFamily: "JakartaBold", color: "#185fcc", fontSize: 15 },
  button: {
    backgroundColor: colors.ink,
    padding: 16,
    borderRadius: 30,
    alignItems: "center",
  },
  light: { backgroundColor: "white", borderColor: colors.ink, borderWidth: 1 },
  badge: {
    fontFamily: "JakartaBold",
    fontSize: 13,
    color: colors.ink,
    backgroundColor: "white",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 22,
  },
  input: {
    fontFamily: "JakartaSemi",
    backgroundColor: "white",
    color: colors.ink,
    padding: 16,
    fontSize: 17,
    borderRadius: 16,
  },
});
