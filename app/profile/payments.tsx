import { CardBackdrop } from "../../components/CardBackdrop";
import {Paystack} from "../../components/Paystack";
import { Dialog as Alert } from "../../components/Dialogs";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import { useState, useRef } from "react";
import {
  ActivityIndicator,
  BackHandler,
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
  const { width: screen, fontScale } = useWindowDimensions();
  const [available, measure] = useState(screen - 36);
  const width = Math.floor(Math.min(available, screen - 36, 360));
  const pager = useRef<ScrollView>(null);
  const [slide, setSlide] = useState(0);
  const market = markets[country];
  const cards = ["Bank card", ...(market?.momo || [])];
  function setupNetwork(provider: string) {
    setPhone("");
    pick({ country, kind: "momo", provider });
    go("setup");
  }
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
    persist(wallet.finishIntro);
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
    page === "bank" ? (market?.banks || []).filter(match) : market?.momo || [];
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
              ><CardBackdrop radius={16} pattern="glass" strength={0.29} />
                <Text style={s.bold}>Skip</Text>
              </Pressable>
            </View>
            <WalletArt network={market?.momo[0]} />
            <View style={{ gap: 14 }}>
              <Text style={[s.title, { textAlign: "center" }]}>
                Your payment methods
              </Text>
              <Text
                style={[s.sub, { textAlign: "center", paddingHorizontal: 16 }]}
              >
                Choose how you’d like to pay for devices and repairs on Fixora.
              </Text>
            </View>
            <View style={{ gap: 10 }}>
              <Button disabled={busy} title="Get started" onPress={start} />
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
        <View style={{ width: 25 }} />
      </View>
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
            <View style={s.panel}><CardBackdrop radius={16} pattern="silk" strength={0.29} />
              <View style={s.row}>
                <Text style={s.sub}>Your balance</Text>
                <Pressable
                  accessibilityLabel={hidden ? "Show balance" : "Hide balance"}
                  hitSlop={12}
                  onPress={() => hide(!hidden)}
                >
                  <Icon name={hidden ? "eye" : "eye-off"} size={21} />
                </Pressable>
              </View>
              <Text style={s.title}>
                {hidden
                  ? "••••••"
                  : (country === "NG"
                      ? "₦"
                      : country === "GH" || !country
                        ? "GH₵"
                        : market?.currency || "") + " 0.00"}
              </Text>
              <Text style={s.sub}>
                Secure checkout is available on eligible orders once Paystack is connected.
              </Text>
              <Button title="Add payment method" onPress={() => go("add")} />
            </View>
            <Paystack/>
            <View style={s.row}>
              <Text style={s.heading}>Payment options</Text>
            </View>
            <View
              onLayout={(e) => measure(e.nativeEvent.layout.width)}
              style={{ alignItems: "center", gap: 10 }}
            >
              <ScrollView
                ref={pager}
                key={width}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                style={{ width, flexGrow: 0, flexShrink: 0 }}
                contentOffset={{ x: slide * width, y: 0 }}
                onMomentumScrollEnd={(e) =>
                  setSlide(Math.round(e.nativeEvent.contentOffset.x / width))
                }
              >
                {cards.map((name, index) => {
                  const mobile = index > 0,
                    entry = saved.find((x) =>
                      mobile
                        ? x.kind === "momo" && x.provider === name
                        : x.kind === "bank",
                    );
                  return (
                    <Pressable
                      key={name}
                      accessibilityRole="button"
                      accessibilityLabel={name}
                      onPress={() => {
                        if (entry) {
                          pick(entry);
                          go("details");
                        } else if (mobile) setupNetwork(name);
                        else open("bank");
                      }}
                      style={{
                        width,
                        flexShrink: 0,
                        backgroundColor: mobile ? "#101734" : "#103ab8",
                        minHeight: Math.max(176 * fontScale, width / 1.65),
                        gap: 12,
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
                        <ProviderIcon
                          mobile={mobile}
                          name={mobile ? name : entry?.provider}
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          fontFamily: "JakartaSemi",
                          fontSize: 13,
                          letterSpacing: 1.1,
                          color: "#eff5ff",
                        }}
                      >
                        {String(
                          session?.user.user_metadata?.full_name || first || "",
                        ).toUpperCase()}
                      </Text>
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
                            {entry?.provider || (mobile ? name : "Choose bank")}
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
              {cards.length > 1 && (
                <View style={{ width, flexDirection: "row", gap: 6 }}>
                  {cards.map((name, i) => (
                    <Pressable
                      key={name}
                      accessibilityRole="button"
                      accessibilityLabel={name}
                      accessibilityState={{ selected: slide === i }}
                      onPress={() => {
                        setSlide(i);
                        pager.current?.scrollTo({
                          x: i * width,
                          animated: true,
                        });
                      }}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        paddingVertical: 6,
                        backgroundColor: "white",
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: i === slide ? colors.blue : "transparent",
                      }}
                    >
                      <ProviderIcon mobile={i > 0} name={name} />
                      <Text
                        style={[s.bold, { fontSize: 11, textAlign: "center" }]}
                      >
                        {name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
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
          <View style={s.panel}><CardBackdrop radius={16} pattern="orbit" strength={0.29} />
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
            {market?.momo.map((name) => (
              <Row
                key={name}
                title={name}
                caption="Mobile money"
                mobile
                onPress={() => setupNetwork(name)}
              />
            ))}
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
            <View style={s.panel}><CardBackdrop radius={16} pattern="ribbon" strength={0.18} />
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
                          x.provider !== item.provider || x.kind !== item.kind,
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
                      item.kind === "momo"
                        ? "Remove the saved number and this preference?"
                        : "Remove this bank preference?",
                      [
                        { text: "Cancel" },
                        {
                          text: "Remove",
                          style: "destructive",
                          onPress: () =>
                            persist(async () => {
                              if (item.kind === "momo")
                                await saveMomo(
                                  item.country,
                                  item.provider,
                                  null,
                                );
                              await wallet.update(saved.filter(isDifferent));
                            }),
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
  body: { padding: 18, gap: 12, flexGrow: 1, paddingBottom: 28 },
  panel: {
    alignSelf: "stretch",
    flexShrink: 0,
    backgroundColor: "white",
    padding: 14,
    borderRadius: 16,
    gap: 9,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  title: {
    fontFamily: "JakartaBold",
    color: colors.ink,
    fontSize: 24,
    letterSpacing: -1,
  },
  heading: {
    fontFamily: "JakartaBold",
    color: colors.ink,
    fontSize: 18,
    letterSpacing: -0.6,
  },
  bold: { fontFamily: "JakartaBold", color: colors.ink, fontSize: 14 },
  sub: {
    fontFamily: "Jakarta",
    color: "#5f6879",
    fontSize: 14,
    lineHeight: 21,
  },
  link: { fontFamily: "JakartaBold", color: "#185fcc", fontSize: 14 },
  button: {
    backgroundColor: colors.ink,
    padding: 13,
    borderRadius: 16,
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
    padding: 13,
    fontSize: 14,
    borderRadius: 16,
  },
});
