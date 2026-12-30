import { CardBackdrop } from "../components/CardBackdrop";
import {useCachedRows} from "../data/screenCache"
import {Image} from "../components/DeviceImage"
import { Scene } from "../components/Scene";
import { FilledIcon as Ionicons } from "../components/FilledIcon";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView } from "../components/TouchFeedback";
import {
  ActivityIndicator,
  Animated,

  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, radius } from "../constants/theme";
import { IconButton } from "../components/IconButton";
import {
  listMyCart,
  removeCartItem,
  updateCartQuantity,
} from "../data/fixoraRepository";

type CartEntry = {
  id: string;
  quantity: number;
  product?: { seller_id?:string;
    id: string;
    is_active: boolean;
    auction_enabled?: boolean;
    name?: string;
    price?: number | string;
    currency?: string;
    image_url?: string;
    image?: string;
    image_urls?: string[];
    stock_quantity?: number | null;
  } | null;
};

import {usePreference} from "../data/paymentPreference"
export default function Cart() {
  const {selected}=usePreference()
  const router = useRouter();
  const [basket,setCart,cached,uid]=useCachedRows<CartEntry>("cart"); const cart=basket.filter(row=>!uid||row.product?.seller_id!==uid);
  const [loading, setLoading] = useState(!cached);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const hasItem = cart.length > 0;
  const currency = cart[0]?.product?.currency || "GHS";
  const units = cart.reduce((n, i) => n + i.quantity, 0);
  const unavailable = (item: CartEntry) =>
    !item.product?.is_active ||
    item.product.auction_enabled ||
    (item.product.stock_quantity != null &&
      item.product.stock_quantity < item.quantity);
  const blocked =
    cart.some(unavailable) ||
    cart.some((i) => (i.product?.currency || "GHS") !== currency);

  const itemEntrance = useRef(new Animated.Value(0)).current;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setError("");
      listMyCart()
        .then((rows) => {
          if (active) setCart(rows as CartEntry[]);
        })
        .catch((reason) => {
          if (active)
            setError(
              reason instanceof Error
                ? reason.message
                : "Could not load your basket.",
            );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [refresh]),
  );
  useEffect(() => {
    if (hasItem)
      Animated.spring(itemEntrance, {
        toValue: 1,
        tension: 48,
        friction: 8,
        useNativeDriver: true,
      }).start();
  }, [hasItem, itemEntrance]);
  const total = cart.reduce(
    (sum, item) => sum + Number(item.product?.price || 0) * item.quantity,
    0,
  );
  const changeQuantity = async (item: CartEntry, delta: number) => {
    if (busyId) return;
    setBusyId(item.id);
    setError("");
    try {
      const next = item.quantity + delta;
      if (
        delta > 0 &&
        item.product?.stock_quantity != null &&
        next > item.product.stock_quantity
      ) {
        throw new Error("Requested quantity exceeds available stock.");
      }
      if (next < 1) await removeCartItem(item.id);
      else await updateCartQuantity(item.id, next);
      setCart((rows) =>
        next < 1
          ? rows.filter((r) => r.id !== item.id)
          : rows.map((r) => (r.id === item.id ? { ...r, quantity: next } : r)),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not update your basket.",
      );
    } finally {
      setBusyId("");
    }
  };
  const formatPrice = (price: number, unit = currency) => {
    try {
      return new Intl.NumberFormat("en-GH", {
        style: "currency",
        currency: unit,
      }).format(price);
    } catch {
      return `${unit} ${price.toLocaleString()}`;
    }
  };
  return (
    <SafeAreaView style={s.safe}>
      <View style={s.content}>
        <View style={s.header}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={s.title}>Your cart</Text>
          <View style={{ width: 42 }} />
        </View>
        {error ? <Text style={s.errorText}>{error}</Text> : null}
        {loading ? (
          <ActivityIndicator color={colors.blue} style={{ marginTop: 32 }} />
        ) : hasItem ? (
          <Animated.ScrollView keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 32 }}
            style={{
              opacity: itemEntrance,
              transform: [
                {
                  translateY: itemEntrance.interpolate({
                    inputRange: [0, 1],
                    outputRange: [22, 0],
                  }),
                },
                {
                  scale: itemEntrance.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.96, 1],
                  }),
                },
              ],
            }}
          >
            <Text
              style={{ fontSize: 17, fontWeight: "700", marginVertical: 16 }}
            >
              {units} {units === 1 ? "item" : "items"} in your cart
            </Text>
            {cart.map((item) => {
              const product = item.product;
              const image =
                product?.image_url ||
                product?.image ||
                product?.image_urls?.[0];
              return (
                <View key={item.id} style={s.item}>
                  <Pressable
                    accessibilityLabel="View product"
                    disabled={!product?.id}
                    onPress={() =>
                      router.push(("/product/" + product?.id) as never)
                    }
                  >
                    {image ? (
                      <Image source={{ uri: image }} style={s.itemImage} />
                    ) : (
                      <View style={[s.itemImage, s.basketBack]}>
                        <Ionicons
                          name="cube-outline"
                          size={28}
                          color={colors.blue}
                        />
                      </View>
                    )}
                  </Pressable>
                  <View style={s.itemCopy}>
                    <Text style={s.itemName}>
                      {product?.name || "Unavailable product"}
                    </Text>
                    <Text style={s.itemPrice}>
                      {formatPrice(
                        Number(product?.price || 0),
                        product?.currency || "GHS",
                      )}
                    </Text>
                    <Text
                      style={[
                        s.itemMeta,
                        unavailable(item) && { color: "#b01833" },
                      ]}
                    >
                      {unavailable(item)
                        ? "Unavailable in this quantity"
                        : item.quantity > 1
                          ? "Line total · " +
                            formatPrice(
                              Number(product?.price || 0) * item.quantity,
                            )
                          : "In stock"}
                    </Text>
                    <View style={s.quantity}>
                      <Pressable
                        accessibilityLabel="Decrease quantity"
                        disabled={!!busyId}
                        onPress={() => changeQuantity(item, -1)}
                        style={s.quantityButton}
                      >
                        <Ionicons name="remove" size={16} color={colors.ink} />
                      </Pressable>
                      <Text style={s.quantityText}>{item.quantity}</Text>
                      <Pressable
                        accessibilityLabel="Increase quantity"
                        disabled={
                          !!busyId ||
                          unavailable(item) ||
                          item.quantity === product?.stock_quantity
                        }
                        onPress={() => changeQuantity(item, 1)}
                        style={s.quantityButton}
                      >
                        <Ionicons name="add" size={16} color={colors.ink} />
                      </Pressable>
                    </View>
                  </View>
                  <Pressable
                    accessibilityLabel="Remove item"
                    hitSlop={10}
                    disabled={!!busyId}
                    onPress={() => changeQuantity(item, -item.quantity)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={colors.muted}
                    />
                  </Pressable>
                </View>
              );
            })}
            <View style={s.summary}><CardBackdrop radius={22} pattern="glass" strength={0.29} />
              <View>
                <Text style={s.summaryLabel}>Subtotal</Text>
                <Text style={s.summaryValue}>{formatPrice(total)}</Text>
              </View>
              <Text style={s.summaryHint}>
                {blocked
                  ? "Check quantities and currency"
                  : "Delivery details at checkout"}
              </Text>
            </View>
            <Pressable
              disabled={Boolean(busyId) || blocked}
              onPress={() => router.push((selected?"/checkout":"/profile/payments") as never)}
              style={({ pressed }) => [
                s.cta,
                (blocked || pressed) && s.pressed,
              ]}
            >
              <Text style={s.ctaText}>Continue to checkout</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/shop" as never)}
              style={s.keep}
            >
              <Text style={s.keepText}>Continue shopping</Text>
            </Pressable>
          </Animated.ScrollView>
        ) : (
          <ScrollView contentContainerStyle={s.empty}>
            <Scene name={error ? "offline" : "basket"} width={224} />
            <Text style={s.heading}>
              {error ? "Basket unavailable" : "Your basket is waiting"}
            </Text>
            <Text style={s.body}>
              {error ||
                "Add a phone, part, or tool and it will appear here ready for delivery or pickup."}
            </Text>
            <Pressable
              style={s.emptyCta}
              onPress={() =>
                error ? setRefresh((n) => n + 1) : router.push("/shop" as never)
              }
            >
              <Text style={s.emptyCtaText}>
                {error ? "Try again" : "Explore the shop"}
              </Text>
            </Pressable>
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 18, flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 20, fontWeight: "800", color: colors.ink },
  headerBag: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  item: {
    marginTop: 14,
    padding: 11,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    flexDirection: "row",
    gap: 12,
  },
  itemImage: {
    width: 90,
    height: 112,
    borderRadius: 16,
    backgroundColor: colors.soft,
  },
  itemCopy: { minWidth: 0, flex: 1, paddingTop: 3 },
  itemName: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "800",
  },
  itemPrice: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 7,
  },
  itemMeta: { color: colors.green, fontSize: 13, lineHeight: 18, marginTop: 8 },
  quantity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  quantityButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  quantityText: {
    minWidth: 15,
    textAlign: "center",
    color: colors.ink,
    fontSize: 13,
    fontWeight: "800",
  },
  summary: {
    marginTop: 18,
    backgroundColor: colors.soft,
    borderRadius: 22,
    padding: 18,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  summaryLabel: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 1,
  },
  summaryValue: {
    color: colors.ink,
    fontSize: 23,
    fontWeight: "800",
    marginTop: 4,
  },
  summaryHint: {
    color: colors.muted,
    fontSize: 14,
    flexShrink: 1,
    textAlign: "right",
    paddingLeft: 14,
    paddingBottom: 3,
  },
  cta: {
    height: 54,
    borderRadius: 18,
    backgroundColor: colors.blue,
    flexDirection: "row",
    gap: 9,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 23,
  },
  ctaText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  keep: { alignItems: "center", marginTop: 15 },
  keepText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  empty: {
    alignItems: "center",
    paddingTop: 36,
    paddingBottom: 26,
    paddingHorizontal: 12,
  },
  basketHalo: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  basketBack: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: "#BFD5FF",
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-7deg" }],
  },
  basketFront: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "7deg" }],
  },
  heading: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 21,
  },
  body: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
    textAlign: "center",
    marginTop: 7,
  },
  emptyCta: {
    height: 52,
    borderRadius: 17,
    backgroundColor: colors.ink,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 24,
  },
  emptyCtaText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  pressed: { opacity: 0.8 },
  errorText: {
    color: colors.accent,
    fontSize: 12,
    marginTop: 12,
    textAlign: "center",
  },
});
