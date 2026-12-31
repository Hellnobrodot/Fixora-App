import {Switch} from "../../components/GlassSwitch";
import {getListingModels} from "../../data/listingModels";
import { ListingDetails, Details } from "../../components/ListingDetails";
import { ProductGallery } from "../../components/ProductGallery";
import { Image } from "../../components/DeviceImage";
import { Dialog as Alert } from "../../components/Dialogs";
import { DeviceField } from "../../components/DeviceField";
import A, {
  FadeInDown,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";

import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton } from "../../components/IconButton";
import { colors } from "../../constants/theme";
import {
  createVendorProduct,
  getMyShopProfile,
  getPublicMediaUrl,
  listMyProducts,
  updateMyProduct,
  uploadMediaFromUri,
} from "../../data/fixoraRepository";
import {
  getProductCatalogBrands,
  productCatalogCategories,
} from "../../constants/productCatalog";

export default function CreateProduct() {
  const [specs, setSpecs] = useState<Details>({});
  const router = useRouter();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editId = typeof edit === "string" ? edit : "";
  const [category, setCategory] = useState<string>(
    productCatalogCategories[0].value,
  );
  const [brand, setBrand] = useState("Apple");
  const [model, setModel] = useState("");
  const [original, setOriginal] = useState<{
    end: string;
    days: number;
    price: number;
    bids: number;
  } | null>(null);
  const [stock, setStock] = useState("1");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [isAuction, setIsAuction] = useState(false);
  const [auctionDays, setAuctionDays] = useState(3);
  const [assets, setAssets] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [saving, setSaving] = useState(false);
  const [loadingProduct, setLoadingProduct] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!editId) return;
    let active = true;
    setLoadingProduct(true);
    listMyProducts()
      .then((rows) => {
        const product = (rows as any[]).find(
          (row) => String(row.id) === editId,
        );
        if (!product)
          throw new Error(
            "This product is unavailable or no longer belongs to your shop.",
          );
        if (!active) return;
        const nextCategory =
          product.category || productCatalogCategories[0].value;
        const matchingBrand = getProductCatalogBrands(nextCategory).find(
          (value) =>
            String(product.name || "")
              .toLowerCase()
              .startsWith(value.toLowerCase() + " "),
        );
        setCategory(nextCategory);
        setSpecs(product.listing_details || {});
        setBrand(product.listing_details?.Brand || matchingBrand || "Other");
        setModel(product.listing_details?.Model || (
          matchingBrand
            ? String(product.name).slice(matchingBrand.length).trim()
            : String(product.name || "")),
        );
        setStock(String(product.stock_quantity ?? 0));
        setAuctionDays(product.auction_duration_days || 3);
        setPrice(String(product.price ?? ""));
        setDescription(String(product.description || ""));
        if (product.auction_enabled)
          setOriginal({
            end: product.auction_ends_at,
            days: product.auction_duration_days,
            price: Number(product.price),
            bids: product.bid_count || 0,
          });
        setIsAuction(
          Boolean(
            product.auction_enabled || product.listing_type === "auction",
          ),
        );
        const photos = Array.isArray(product.image_urls)
          ? product.image_urls
          : product.image_url
            ? [product.image_url]
            : [];
        setAssets(
          photos
            .slice(0, 4)
            .map((uri: string) => ({ uri }) as ImagePicker.ImagePickerAsset),
        );
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load this product.",
          );
      })
      .finally(() => {
        if (active) setLoadingProduct(false);
      });
    return () => {
      active = false;
    };
  }, [editId]);

  const brands = getProductCatalogBrands(category);
  const models = getListingModels(category, brand);
  const title =
    brand === "Other" || model.startsWith(brand+" ") ? model : [brand, model].filter(Boolean).join(" ");

  const choosePhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Allow photo access to add product images.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: 4,
      quality: 0.88,
    });
    if (!result.canceled) setAssets(result.assets.slice(0, 4));
  };

  const publish = async () => {
    if (
      original?.bids &&
      (!isAuction ||
        auctionDays !== original.days ||
        Number(price) !== original.price)
    ) {
      setError("The auction terms cannot change after the first bid.");
      return;
    }
    if (
      !category ||
      !brand ||
      !model ||
      !description.trim() ||
      !Number.isFinite(Number(price)) ||
      Number(price) <= 0
    ) {
      setError(
        "Choose a category, brand, and model, then add a valid price and description.",
      );
      return;
    }
    if (!/^\d{1,7}$/.test(stock)) {
      setError("Enter a whole number of units.");
      return;
    }
    if (assets.length < 4) {
      setError("Choose at least four product photos.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if(!editId && !(await getMyShopProfile())?.id){
        Alert.alert("Save your shop first","Your listing draft will stay here while you set up your shop.",[
          {text:"Cancel",style:"cancel"},
          {text:"Open shop",onPress:()=>router.push("/vendor-shop" as never)}
        ]);
        return;
      }
      const image_urls = await Promise.all(
        assets.map(async (asset, index) => {
          if (/^https?:\/\//i.test(asset.uri)) return asset.uri;
          const ext = asset.fileName?.split(".").pop()?.toLowerCase() || "jpg";
          const upload = await uploadMediaFromUri(
            "product-media",
            `products/${Date.now()}-${index}.${ext}`,
            asset.uri,
            asset.mimeType || "image/jpeg",
          );
          return getPublicMediaUrl("product-media", upload.path);
        }),
      );
      const input = {
        name: title,
        brand,
        listing_details: {
          ...specs,
          Model: model,
          Brand: brand,
          Category: category,
        },
        price: Number(price),
        description: description.trim(),
        category,
        image_urls,
        stock_quantity: isAuction ? 1 : Number(stock),
        auction_enabled: isAuction,
        ...(isAuction
          ? {
              auction_duration_days: auctionDays,
              auction_ends_at:
                original?.end && original.days === auctionDays
                  ? original.end
                  : new Date(
                      Date.now() + auctionDays * 24 * 60 * 60 * 1000,
                    ).toISOString(),
            }
          : {}),
      };
      const product = editId
        ? await updateMyProduct(editId, input)
        : await createVendorProduct(input);
      Alert.alert(
        editId ? "Product updated" : "Product published",
        editId
          ? "Your listing changes have been saved."
          : "Your listing is now available in the Brelap marketplace.",
        [
          {
            text: "Done",
            onPress: () => router.replace(`/product/${product.id}` as never),
          },
        ],
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not publish your product.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={styles.title}>
            {editId ? "Edit product" : "New product"}
          </Text>
          <View style={{ width: 42 }} />
        </View>
        <Text style={styles.sectionEyebrow}>PRODUCT DETAILS</Text>
        <Text style={styles.label}>Category</Text>
        <DeviceField
          title="Category"
          items={productCatalogCategories.map((x) => x.label)}
          value={
            productCatalogCategories.find((x) => x.value === category)?.label ||
            ""
          }
          select={(label) => {
            const value = productCatalogCategories.find(
              (x) => x.label === label,
            )?.value;
            if (value && category !== value) {
              setCategory(value);
              setBrand(getProductCatalogBrands(value)[0] || "");
              setModel("");
              setSpecs((x) => ({ ...x, Network: "", Storage: "" }));
            }
          }}
        />
        <Text style={styles.label}>Brand</Text>
        <DeviceField
          title="Brand"
          items={brands}
          value={brand}
          select={(v) => {
            if (brand !== v) {
              setBrand(v);
              setModel("");
              setSpecs((x) => ({ ...x, Network: "", Storage: "" }));
            }
          }}
        />
        <Text style={styles.label}>Model</Text>
        <DeviceField
          title="Model"
          brand={brand}
          items={models
            .map((x) => x.name)
            .filter((n) => !n.startsWith("Other"))}
          images={Object.fromEntries(models.map((m) => [m.name, m.image]))}
          value={model}
          select={(v) => {
            setModel(v);
            setSpecs((x) => ({ ...x, Network: "", Storage: "" }));
          }}
          custom={brand==="Other" || !["phones","tablets","computers"].includes(category)}
        />
        <View style={styles.titlePreview}>
          <View style={{ flex: 1 }}>
            <Text style={styles.titlePreviewLabel}>PRODUCT TITLE</Text>
            <Text style={styles.titlePreviewValue}>
              {title || "Select a category, brand, and model"}
            </Text>
          </View>
        </View>
        <ListingDetails
          value={specs}
          set={setSpecs}
          category={category}
          model={model}
          brand={brand}
          auction={isAuction}
        />
        {!isAuction && (
          <>
            <Text style={styles.label}>Units in stock</Text>
            <TextInput
              style={styles.input}
              value={stock}
              keyboardType="number-pad"
              onChangeText={setStock}
              maxLength={7}
            />
          </>
        )}
        <Text style={styles.label}>
          {isAuction ? "Starting bid (GHS)" : "Price (GHS)"}
        </Text>
        <TextInput
          editable={!original?.bids}
          value={price}
          onChangeText={setPrice}
          placeholder="0.00"
          keyboardType="decimal-pad"
          style={styles.input}
        />
        <A.View
          layout={LinearTransition.duration(180)}
          style={styles.auctionCard}
        >
          <View style={styles.auctionHead}>
            <View style={styles.auctionIcon}>
              <Ionicons name="hammer" size={17} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.auctionTitle}>Auction listing</Text>
              <Text style={styles.auctionHint}>
                Your price becomes the starting bid
              </Text>
            </View>
            <Switch
              accessibilityLabel="Auction listing"
              disabled={!!original?.bids}
              value={isAuction}
              trackColor={{ true: colors.blue, false: "#dadde6" }}
              onValueChange={setIsAuction}
            />
          </View>
          {isAuction && (
            <A.View
              entering={FadeInDown.duration(180)}
              exiting={FadeOut.duration(110)}
              style={styles.durationArea}
            >
              <Text style={styles.durationLabel}>Auction duration</Text>
              <View style={styles.durationRow}>
                {[1, 2, 3, 4, 5, 6].map((day) => (
                  <Pressable
                    key={day}
                    disabled={!!original?.bids}
                    onPress={() => setAuctionDays(day)}
                    style={[
                      styles.durationOption,
                      auctionDays === day && styles.durationOptionActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.durationText,
                        auctionDays === day && styles.durationTextActive,
                      ]}
                    >
                      {day}d
                    </Text>
                  </Pressable>
                ))}
              </View>
            </A.View>
          )}
        </A.View>
        <Text style={styles.label}>Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Describe condition, included items, and delivery details"
          style={[styles.input, styles.multiline]}
          multiline
          textAlignVertical="top"
        />
        <View style={styles.photoHeading}>
          <View>
            <Text style={styles.label}>Product photos</Text>
            <Text style={styles.hint}>
              Add at least four; swipe through the previews.
            </Text>
          </View>
          <Text style={styles.count}>{assets.length}/4</Text>
        </View>
        <View>
          {assets.length > 0 && (
            <ProductGallery
              key={assets.map((x) => x.uri).join("|")}
              photos={assets.map((x) => x.uri)}
              cover={(i) =>
                setAssets((old) => [old[i], ...old.filter((_, n) => n !== i)])
              }
            />
          )}
          <Pressable
            onPress={() => void choosePhotos()}
            style={styles.addPhoto}
          >
            <Ionicons name="add" size={27} color={colors.blue} />
            <Text style={styles.addPhotoText}>
              {assets.length ? "Change photos" : "Choose photos"}
            </Text>
          </Pressable>
        </View>
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <Pressable
          disabled={saving}
          onPress={() => void publish()}
          style={[styles.publish, saving && { opacity: 0.65 }]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.publishText}>
              {editId ? "Save changes" : "Publish product"}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 18, paddingBottom: 38 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: { color: colors.ink, fontSize: 19, fontWeight: "800" },
  sectionEyebrow: {
    color: colors.blue,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginTop: 8,
  },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 16,
    marginBottom: 7,
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#f4f6f8",
    paddingHorizontal: 13,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.line,
  },
  multiline: { minHeight: 96, paddingTop: 12 },
  selectRow: { flexDirection: "column", gap: 0 },
  selectColumn: { flex: 1 },
  selectField: {
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: "#f4f6f8",
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  selectValue: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: "700" },
  placeholder: { color: colors.muted, fontWeight: "500" },
  titlePreview: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 58,
    borderRadius: 14,
    paddingHorizontal: 13,
    marginTop: 13,
    backgroundColor: "#f7f8fa",
    borderWidth: 1,
    borderColor: colors.line,
  },
  titlePreviewLabel: {
    color: colors.blue,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  titlePreviewValue: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 3,
  },
  auctionCard: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 13,
    backgroundColor: "#fff",
  },
  auctionHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  auctionIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  auctionTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  auctionHint: { color: colors.muted, fontSize: 10, marginTop: 3 },
  toggle: {
    width: 46,
    height: 27,
    borderRadius: 14,
    backgroundColor: "#d9dde3",
    padding: 3,
    justifyContent: "center",
  },
  toggleActive: { backgroundColor: colors.blue },
  toggleKnob: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#fff",
  },
  toggleKnobActive: { alignSelf: "flex-end" },
  durationArea: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: 13,
    paddingTop: 12,
  },
  durationLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 9,
  },
  durationRow: { flexDirection: "row", gap: 7 },
  durationOption: {
    flex: 1,
    height: 34,
    borderRadius: 11,
    backgroundColor: "#f4f6f8",
    alignItems: "center",
    justifyContent: "center",
  },
  durationOptionActive: { backgroundColor: colors.blue },
  durationText: { color: colors.muted, fontSize: 11, fontWeight: "800" },
  durationTextActive: { color: "#fff" },
  photoHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
  },
  hint: { color: colors.muted, fontSize: 11 },
  count: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  previews: { gap: 9, paddingVertical: 12 },
  preview: {
    width: 104,
    height: 110,
    borderRadius: 13,
    backgroundColor: colors.soft,
  },
  addPhoto: {
    width: 112,
    height: 110,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8fafc",
  },
  addPhotoText: {
    color: colors.blue,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 4,
  },
  error: { color: "#c93636", fontSize: 12, marginTop: 12 },
  publish: {
    minHeight: 52,
    borderRadius: 15,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  publishText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});
