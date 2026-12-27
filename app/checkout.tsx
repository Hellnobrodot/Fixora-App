import {usePreference} from "../data/paymentPreference";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { colors, radius } from "../constants/theme";
import { IconButton } from "../components/IconButton";
import { checkoutCart, listMyCart } from "../data/fixoraRepository";

type CartProduct = {
  name?: string;
  price?: number | string;
  currency?: string;
  image_url?: string;
  image?: string;
  image_urls?: string[];
};
type CartEntry = { id: string; quantity: number; product?: CartProduct | null };

const ghanaLocations = [
  ["New Market", "Central"], ["Osu", "Accra"], ["East Legon", "Accra"],
  ["Airport Residential", "Accra"], ["Madina", "Accra"], ["Spintex", "Accra"],
  ["Kumasi Central", "Kumasi"], ["Adum", "Kumasi"], ["Cape Coast", "Central Region"],
  ["Takoradi", "Western Region"], ["Tamale Central", "Northern Region"],
];

export default function Checkout() {
  const router = useRouter();
  const {value:preference}=usePreference();
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartLoading, setCartLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [address, setAddress] = useState("");
  const [locationsOpen, setLocationsOpen] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let active = true;
    listMyCart()
      .then(rows => { if (active) setCart(rows as CartEntry[]); })
      .catch(error => { if (active) setCheckoutError(error instanceof Error ? error.message : "Could not load your basket."); })
      .finally(() => { if (active) setCartLoading(false); });
    return () => { active = false; };
  }, []);

  const itemTotal = cart.reduce((sum, item) => sum + Number(item.product?.price || 0) * item.quantity, 0);
  const currency = cart[0]?.product?.currency || "GHS";
  const filteredLocations = useMemo(() => {
    const query = address.trim().toLowerCase();
    if (!query) return ghanaLocations.slice(0, 6);
    return ghanaLocations.filter(([name, region]) => `${name} ${region}`.toLowerCase().includes(query)).slice(0, 6);
  }, [address]);
  const formatPrice = (amount: number) => {
    try { return new Intl.NumberFormat("en-GH", { style: "currency", currency }).format(amount); }
    catch { return `${currency} ${amount.toLocaleString()}`; }
  };

  const getCurrentLocation = async () => {
    setLocating(true);
    setLocationMessage("");
    setCheckoutError("");
    try {
      const Location = await import("expo-location");
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationMessage("Location permission was not granted. Enter your delivery address instead.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const places = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      const place = places[0];
      const result = [place?.name, place?.district || place?.city, place?.region].filter(Boolean).join(", ");
      if (!result) {
        setLocationMessage("We couldn’t read a street address. Enter it below.");
        return;
      }
      setAddress(result);
      setLocationsOpen(false);
      setLocationMessage("Current location added. Check the address before placing your order.");
    } catch {
      setLocationMessage("Could not get your location. Enter your delivery address instead.");
    } finally {
      setLocating(false);
    }
  };

  const placeOrder = async () => {
    const deliveryAddress = address.trim();
    if (!cart.length) {
      setCheckoutError("Your basket is empty.");
      return;
    }
    if (deliveryAddress.length < 5) {
      setCheckoutError("Enter a complete delivery address before placing your order.");
      setLocationsOpen(true);
      return;
    }
    setSubmitting(true);
    setCheckoutError("");
    try {
      await checkoutCart(deliveryAddress, 0);
      router.replace("/profile/orders" as never);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Could not place your order.");
    } finally {
      setSubmitting(false);
    }
  };

  return <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <IconButton name="chevron-back" onPress={() => router.back()} />
        <Text style={styles.title}>Checkout</Text>
        <View style={styles.headerBalance} />
      </View>

      <Text style={styles.heading}>Delivery address</Text>
      <Text style={styles.intro}>Choose your current location or enter where the seller should deliver your order.</Text>
      <View style={styles.addressCard}>
        <View style={styles.inputRow}>
          <Ionicons name="location-outline" size={19} color={colors.blue} />
          <TextInput
            value={address}
            onChangeText={value => { setAddress(value); setLocationsOpen(true); setLocationMessage(""); }}
            onFocus={() => setLocationsOpen(true)}
            placeholder="Street, area, city"
            placeholderTextColor={colors.muted}
            autoCapitalize="words"
            returnKeyType="done"
            accessibilityLabel="Delivery address"
            style={styles.addressInput}
          />
        </View>
        <Pressable onPress={() => void getCurrentLocation()} disabled={locating} style={styles.locationButton}>
          {locating ? <ActivityIndicator size="small" color={colors.blue} /> : <Ionicons name="navigate-outline" size={17} color={colors.blue} />}
          <Text style={styles.locationButtonText}>{locating ? "Finding location…" : "Use my current location"}</Text>
        </Pressable>
        {locationsOpen && filteredLocations.length > 0 && <View style={styles.suggestions}>
          {filteredLocations.map(([name, region]) => (
            <Pressable key={name} onPress={() => { setAddress(`${name}, ${region}, Ghana`); setLocationsOpen(false); }} style={styles.suggestion}>
              <Ionicons name="location-outline" size={16} color={colors.blue} />
              <Text style={styles.suggestionText}>{name}, {region}, Ghana</Text>
            </Pressable>
          ))}
        </View>}
        {!!locationMessage && <Text style={styles.helper}>{locationMessage}</Text>}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.heading}>Order summary</Text>
        <Text style={styles.itemCount}>{cart.length} {cart.length === 1 ? "item" : "items"}</Text>
      </View>
      <View style={styles.orderCard}>
        {cartLoading ? <ActivityIndicator color={colors.blue} style={styles.loading} /> : cart.map(item => {
          const product = item.product;
          const image = product?.image_url || product?.image || product?.image_urls?.[0];
          const unitPrice = Number(product?.price || 0);
          return <View key={item.id} style={styles.orderItem}>
            {image
              ? <Image source={{ uri: image }} style={styles.productImage} />
              : <View style={[styles.productImage, styles.imagePlaceholder]}><Ionicons name="cube-outline" size={20} color={colors.muted} /></View>}
            <View style={styles.productCopy}>
              <Text numberOfLines={2} style={styles.productName}>{product?.name || "Unavailable product"}</Text>
              <Text style={styles.productQuantity}>Quantity {item.quantity}</Text>
            </View>
            <Text style={styles.productTotal}>{formatPrice(unitPrice * item.quantity)}</Text>
          </View>;
        })}
        {!cartLoading && cart.length === 0 && <View style={styles.emptyCart}>
          <Text style={styles.emptyText}>{checkoutError || "Your basket is empty."}</Text>
          <Pressable onPress={() => router.replace("/shop" as never)}><Text style={styles.shopLink}>Browse the shop</Text></Pressable>
        </View>}
        {!!cart.length && <>
          <View style={styles.divider} />
          <View style={styles.totalRow}><Text style={styles.totalLabel}>Items total</Text><Text style={styles.totalValue}>{formatPrice(itemTotal)}</Text></View>
          <View style={styles.totalRow}><Text style={styles.totalLabel}>Delivery</Text><Text style={styles.deliveryValue}>Confirmed with seller</Text></View>
          <View style={[styles.totalRow, styles.grandTotal]}><Text style={styles.grandTotalLabel}>Total due</Text><Text style={styles.grandTotalValue}>{formatPrice(itemTotal)}</Text></View>
        </>}
      </View>

      <Pressable style={[styles.totalRow,{paddingVertical:16}]} onPress={()=>router.push("/profile/payments")}><Text style={styles.totalLabel}>Payment preference</Text><Text style={styles.deliveryValue}>{preference||"Choose"} ›</Text></Pressable>
      <View style={styles.paymentNote}>
        <Ionicons name="information-circle-outline" size={19} color={colors.blue} />
        <Text style={styles.paymentCopy}>This places a pending order in your account. Payment and delivery fees are not collected here yet.</Text>
      </View>
      {!!checkoutError && <Text accessibilityRole="alert" style={styles.error}>{checkoutError}</Text>}
      <Pressable
        testID="confirm-delivery-button"
        disabled={cartLoading || cart.length === 0 || submitting}
        onPress={() => void placeOrder()}
        style={({ pressed }) => [styles.placeOrderButton, pressed && styles.pressed, (cartLoading || !cart.length || submitting) && styles.disabled]}
      >
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.placeOrderText}>Place order</Text>}
        {!submitting && <Ionicons name="arrow-forward" size={18} color="#fff" />}
      </Pressable>
      <Pressable onPress={() => router.push("/cart" as never)} style={styles.editCart}>
        <Text style={styles.editCartText}>Edit basket</Text>
      </Pressable>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 18, paddingBottom: 32 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 },
  title: { color: colors.ink, fontSize: 20, fontWeight: "900" },
  headerBalance: { width: 42 },
  heading: { color: colors.ink, fontSize: 18, fontWeight: "900" },
  intro: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 12 },
  addressCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 13 },
  inputRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 9 },
  addressInput: { flex: 1, color: colors.ink, fontSize: 14, paddingVertical: 8 },
  locationButton: { minHeight: 42, borderTopWidth: 1, borderTopColor: colors.line, marginTop: 5, paddingTop: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  locationButtonText: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  suggestions: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 7, paddingTop: 4 },
  suggestion: { minHeight: 38, flexDirection: "row", alignItems: "center", gap: 8 },
  suggestionText: { color: colors.ink, fontSize: 12 },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  sectionHeading: { marginTop: 24, marginBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  itemCount: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  orderCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, paddingHorizontal: 13 },
  loading: { padding: 24 },
  orderItem: { minHeight: 78, paddingVertical: 11, flexDirection: "row", alignItems: "center", gap: 10 },
  productImage: { width: 52, height: 56, borderRadius: 12, backgroundColor: colors.soft },
  imagePlaceholder: { alignItems: "center", justifyContent: "center" },
  productCopy: { flex: 1 },
  productName: { color: colors.ink, fontSize: 12, lineHeight: 17, fontWeight: "800" },
  productQuantity: { color: colors.muted, fontSize: 10, marginTop: 5 },
  productTotal: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  divider: { height: 1, backgroundColor: colors.line, marginTop: 2, marginBottom: 6 },
  totalRow: { minHeight: 35, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  totalLabel: { color: colors.muted, fontSize: 12 },
  totalValue: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  deliveryValue: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  grandTotal: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 3, paddingVertical: 8 },
  grandTotalLabel: { color: colors.ink, fontSize: 14, fontWeight: "900" },
  grandTotalValue: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  emptyCart: { alignItems: "center", paddingVertical: 20 },
  emptyText: { color: colors.muted, fontSize: 12 },
  shopLink: { color: colors.blue, fontWeight: "800", fontSize: 12, marginTop: 8 },
  paymentNote: { marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: "#EEF4FF", flexDirection: "row", alignItems: "flex-start", gap: 8 },
  paymentCopy: { flex: 1, color: colors.ink, fontSize: 11, lineHeight: 16 },
  error: { color: colors.accent, fontSize: 12, marginTop: 12, textAlign: "center" },
  placeOrderButton: { minHeight: 52, marginTop: 16, borderRadius: 16, backgroundColor: colors.blue, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  placeOrderText: { color: "#fff", fontSize: 14, fontWeight: "900" },
  editCart: { alignItems: "center", paddingVertical: 14 },
  editCartText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.82 },
});
