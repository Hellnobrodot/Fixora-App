import {WatchButton} from "../components/Watching"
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
  const [title, pick] = useState(""),
    [expanded, expand] = useState(false),
    [info, type] = useState(""),
    [min, low] = useState(""),
    [max, high] = useState(""),
    [image, attach] = useState<Picker.ImagePickerAsset>(),
    [busy, wait] = useState(false),
    [allowed, approve] = useState<boolean>(),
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
        .then((a) =>
          approve(
            a.some(
              (v: any) =>
                v.status === "approved" &&
                ["vendor", "repairer"].includes(v.application_type),
            ),
          ),
        )
        .catch(() => warn("Unable to verify your account."));
  }, [id, uid]);
  const name = title.trim();
  const general = templates.slice(0, 6).includes(name);
  async function choosePhoto() {
    try {
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.85,
      });
      if (!result.canceled) attach(result.assets[0]);
    } catch {
      Dialog.alert(
        "Could not open photos",
        "Check photo access and try again.",
      );
    }
  }
  async function save() {
    wait(true);
    try {
      if (offer) {
        if (!uid || !offer.owner_id || uid === offer.owner_id)
          throw Error("Choose a different provider to request a repair.");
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
      if (name.length < 3)
        throw Error("Enter a service name with at least three characters.");
      if (!info.trim()) throw Error("Describe what your service includes.");
      const validPrice = (value: string) =>
        /^\d+(?:\.\d{1,2})?$/.test(value) && +value > 0;
      if ((!general || min || max) && (!validPrice(min) || +min >= 1e9))
        throw Error(
          "Enter a positive price below GH₵ 1 billion with up to two decimal places.",
        );
      if (max && (!validPrice(max) || +max < +min || +max > 1e9))
        throw Error(
          "Enter a maximum at least as high as your price and up to GH₵ 1 billion.",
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
      const { error } = await supabase.from("service_offers").insert({
        title: name,
        details: info.trim(),
        image: url,
        low: min ? +min : null,
        high: max && +max > +min ? +max : null,
      });
      if (error) throw error;
      update((x) => x + 1);
      pick("");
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
      style={[ui.field, { minHeight: 92, textAlignVertical: "top" }]}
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
          <Art cover title={offer.title} image={offer.image} />
          <Text style={ui.title}>{offer.title}</Text>
          <Text style={ui.accent}>{cost(offer)}</Text><WatchButton service={offer.id} owner={offer.owner_id}/>
          {!!offer.details && <Text style={ui.meta}>{offer.details}</Text>}
          {uid && uid === offer.owner_id && (
            <Text style={ui.meta}>
              This is your service. Choose another provider to request a repair.
            </Text>
          )}
          {uid && offer.owner_id && uid !== offer.owner_id && (
            <Btn
              label="Contact provider"
              onPress={() =>
                router.push({
                  pathname: "/chat",
                  params: { messageTo: offer.owner_id },
                })
              }
            />
          )}
          <Btn
            light
            label="View provider"
            onPress={() => router.push(("/profile/" + offer.owner_id) as never)}
          />
          {uid && offer.owner_id && uid !== offer.owner_id && (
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
                <Text style={ui.accent}>Service name</Text>
                <TextInput
                  style={ui.field}
                  value={title}
                  maxLength={90}
                  placeholder="e.g. Laptop cleaning"
                  onChangeText={pick}
                />
                <Btn
                  light
                  label={
                    expanded ? "Hide suggestions" : "Choose a suggested name"
                  }
                  onPress={() => expand(!expanded)}
                />
                {expanded && (
                  <View style={ui.wrap}>
                    {templates.map((t) => (
                      <Btn
                        label={t}
                        key={t}
                        light={name !== t}
                        onPress={() => {
                          pick(t);
                          expand(false);
                        }}
                      />
                    ))}
                  </View>
                )}
                <Art cover title={name} image={image?.uri} />
                <View style={ui.wrap}>
                  <Btn
                    disabled={busy}
                    light
                    label={image ? "Change photo" : "Add cover photo"}
                    onPress={choosePhoto}
                  />
                  {!!image && (
                    <Btn
                      disabled={busy}
                      light
                      label="Remove photo"
                      onPress={() => attach(undefined)}
                    />
                  )}
                </View>
                <Text style={ui.accent}>Description</Text>
                {details}
                <Text style={ui.accent}>Price in Ghana cedis</Text>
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
            {!err && allowed === undefined && (
              <Text style={ui.meta}>Checking account…</Text>
            )}
            {allowed === false && (
              <Text style={ui.meta}>
                Approved vendors and repairers can publish services.
              </Text>
            )}
            <Text style={ui.title}>Published services</Text>
            <Offers manage refresh={refresh} />
          </>
        )
      )}
    </Page>
  );
}
