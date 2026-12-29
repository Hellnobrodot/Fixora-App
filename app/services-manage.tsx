import { useEffect, useState } from "react";
import { useRouter, useLocalSearchParams } from "expo-router";
import { View, TextInput, Text } from "react-native";
import * as Picker from "expo-image-picker";
import { Art, Offers, cost, templates } from "../components/Offers";
import { Page, ui, Btn } from "../components/OrderKit";
import {
  listMyVendorApplications,
  uploadMediaFromUri,
  getPublicMediaUrl,
} from "../data/fixoraRepository";
import { supabase } from "../supabase";
import { Dialog } from "../components/Dialogs";
import { useAuth } from "../data/AuthContext";
export default function Services() {
  const { id } = useLocalSearchParams<{ id?: string }>(),
    router = useRouter(),
    uid = useAuth().session?.user.id;
  const [title, pick] = useState(templates[0]),
    [info, type] = useState(""),
    [min, low] = useState(""),
    [max, high] = useState(""),
    [image, attach] = useState<Picker.ImagePickerAsset>(),
    [busy, wait] = useState(false),
    [allowed, approve] = useState(false),
    [offer, set] = useState<any>(),
    [device, model] = useState(""),
    [refresh, update] = useState(0),
    [err, warn] = useState("");
  useEffect(() => {
    if (id)
      supabase
        .from("service_offers")
        .select("*")
        .eq("id", id)
        .single()
        .then(({ data }) =>
          data ? set(data) : warn("This service is unavailable."),
        );
    else
      listMyVendorApplications()
        .then((a) => approve(a.some((v: any) => v.status === "approved")))
        .catch(() => warn("Unable to verify your account."));
  }, [id]);
  const general = templates.indexOf(title) < 6;
  async function save() {
    wait(true);
    try {
      if (offer) {
        const { data, error } = await supabase
          .from("repair_requests")
          .insert({
            customer_id: uid,
            repairer_id: offer.owner_id,
            issue: offer.title,
            device_category: "Device",
            device_brand: "Device ·",
            device_model: device.trim(),
            issue_details: info,
            offer_id: id,
          })
          .select("id")
          .single();
        if (error) throw error;
        router.replace(("/repair-orders?id=" + data.id) as never);
        return;
      }
      if (
        (!general || min || max) &&
        (!(Number(min) > 0) || !isFinite(+min) || (max && !(+max >= +min)))
      )
        throw Error(
          "Enter a positive price and a valid upper price if needed.",
        );
      let url = null;
      if (image) {
        const file = await uploadMediaFromUri(
          "product-media",
          "services/" +
            Date.now() +
            "." +
            (image.mimeType || "image/jpeg").split("/")[1],
          image.uri,
          image.mimeType || "image/jpeg",
        );
        url = getPublicMediaUrl("product-media", file.path);
      }
      const { error } = await supabase
        .from("service_offers")
        .insert({
          title,
          details: info.trim(),
          image: url,
          low: min ? +min : null,
          high: max ? +max : null,
        });
      if (error) throw error;
      update((x) => x + 1);
      attach(undefined);
      type("");
      low("");
      high("");
      Dialog.alert(
        "Service published",
        "Your offer is available on your profile.",
      );
    } catch (e: any) {
      Dialog.alert("Unable to save", e.message);
    } finally {
      wait(false);
    }
  }
  const details = (
    <TextInput
      style={ui.field}
      placeholder={id ? "Describe the issue" : "Describe your service"}
      multiline
      value={info}
      maxLength={1200}
      onChangeText={type}
    />
  );
  return (
    <Page title={id ? "Service details" : "My services"}>
      {!!err && <Text style={ui.meta}>{err}</Text>}
      {offer ? (
        <View style={ui.card}>
          <Art title={offer.title} image={offer.image} />
          <Text style={ui.title}>{offer.title}</Text>
          <Text style={ui.accent}>{cost(offer)}</Text>
          <Text style={ui.meta}>{offer.details}</Text>
          {uid !== offer.owner_id && (
            <Btn
              label="Contact provider"
              onPress={() =>
                router.push(("/community?messageTo=" + offer.owner_id) as never)
              }
            />
          )}
          <Btn
            light
            label="View provider"
            onPress={() => router.push(("/profile/" + offer.owner_id) as never)}
          />
          {uid !== offer.owner_id && (
            <>
              <TextInput
                style={ui.field}
                placeholder="Device brand and model"
                value={device}
                onChangeText={model}
              />
              {details}
              <Text style={ui.meta}>
                Your request starts pending. Approve the final quote before
                handing over your device.
              </Text>
              <Btn
                disabled={busy || !device.trim()}
                label="Send service request"
                onPress={save}
              />
            </>
          )}
        </View>
      ) : (
        !id && (
          <>
            {allowed && (
              <View style={ui.card}>
                <Text style={ui.title}>New service</Text>
                <View style={ui.row}>
                  <Art title={title} image={image?.uri} />
                  <Btn
                    light
                    label={image ? "Restore illustration" : "Upload cover"}
                    onPress={async () => {
                      if (image) return attach(undefined);
                      const r = await Picker.launchImageLibraryAsync({
                        mediaTypes: ["images"],
                        quality: 0.85,
                      });
                      if (!r.canceled) attach(r.assets[0]);
                    }}
                  />
                </View>
                <View style={ui.wrap}>
                  {templates.map((t) => (
                    <Btn
                      label={t}
                      key={t}
                      light={title !== t}
                      onPress={() => pick(t)}
                    />
                  ))}
                </View>
                {details}
                <Text style={ui.meta}>
                  {general
                    ? "Leave both fields blank for “Contact for price”."
                    : "A price is required. Add a maximum for a price range."}
                </Text>
                <View style={ui.row}>
                  <TextInput
                    style={[ui.field, { flex: 1 }]}
                    keyboardType="decimal-pad"
                    placeholder="GH₵ Price"
                    value={min}
                    onChangeText={low}
                  />
                  <TextInput
                    style={[ui.field, { flex: 1 }]}
                    keyboardType="decimal-pad"
                    placeholder="GH₵ Maximum"
                    value={max}
                    onChangeText={high}
                  />
                </View>
                <Btn
                  disabled={busy}
                  label={busy ? "Publishing…" : "Publish service"}
                  onPress={save}
                />
              </View>
            )}
            <Offers refresh={refresh} />
          </>
        )
      )}
    </Page>
  );
}
