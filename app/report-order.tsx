import { CardBackdrop } from "../components/CardBackdrop";
import { Text, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useState, useEffect } from "react";
import * as Picker from "expo-image-picker";
import { Page, Btn, CopyId, ui } from "../components/OrderKit";
import { Dialog } from "../components/Dialogs";
import { supabase } from "../supabase";
import { uploadMediaFromUri } from "../data/fixoraRepository";
export default function Report() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const [issue, choose] = useState(""),
    [details, type] = useState(""),
    [solution, want] = useState(""),
    [file, attach] = useState<Picker.ImagePickerAsset>(),
    [cases, set] = useState<any[]>([]),
    [busy, wait] = useState(false),
    [done, finish] = useState(false);
  useEffect(() => {
    supabase
      .from("order_cases")
      .select("*")
      .eq("ref", id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (data) set(data);
      });
  }, [id]);
  async function submit() {
    wait(true);
    try {
      let evidence = null;
      if (file) {
        const mime =
          file.mimeType || (file.type === "video" ? "video/mp4" : "image/jpeg");
        if ((file.fileSize || 0) > 31457280)
          throw Error("Select a file under 30 MB.");
        evidence = (
          await uploadMediaFromUri(
            "order-evidence",
            Date.now() + "." + mime.split("/")[1],
            file.uri,
            mime,
          )
        ).path;
      }
      const { data, error } = await supabase
        .from("order_cases")
        .insert({ ref: id, kind, issue, details, solution, evidence })
        .select()
        .single();
      if (error) throw error;
      set([data, ...cases]);
      finish(true);
    } catch (e: any) {
      Dialog.alert("Could not submit report", e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Page title={done ? "Report submitted" : "Order support"}>
      {cases.map((c) => (
        <View key={c.id} style={ui.card}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
          <Text style={ui.accent}>
            {c.status} · {new Date(c.created_at).toLocaleDateString()}
          </Text>
          <Text style={ui.title}>{c.issue}</Text>
          <Text style={ui.meta}>
            {c.details} · {c.solution}
            {c.evidence ? " · Evidence attached" : ""}
          </Text>
          <CopyId value={c.id} />
        </View>
      ))}
      {!done && (
        <View style={ui.card}><CardBackdrop radius={20} pattern="silk" strength={0.29} />
          <Text style={ui.title}>What happened?</Text>
          <View style={ui.wrap}>
            {[
              ...(kind === "repair"
                ? ["Repair quality", "Quote issue"]
                : ["Wrong item", "Missing item"]),
              "Late delivery",
              "Damage",
              "Payment issue",
              "Other",
            ].map((x) => (
              <Btn
                key={x}
                light={issue !== x}
                label={x}
                onPress={() => choose(x)}
              />
            ))}
          </View>
          <TextInput
            style={[ui.field, { minHeight: 100, textAlignVertical: "top" }]}
            placeholder="Explain the issue in your own words"
            value={details}
            onChangeText={type}
            maxLength={2000}
            multiline
          />
          <Btn
            light
            label={
              file
                ? "Remove " + (file.fileName || "attachment")
                : "Add a photo or video · optional"
            }
            onPress={async () => {
              if (file) return attach(undefined);
              try {
                const result = await Picker.launchImageLibraryAsync({
                  mediaTypes: ["images", "videos"],
                  quality: 0.8,
                });
                if (!result.canceled) attach(result.assets[0]);
              } catch {
                Dialog.alert(
                  "Unable to open gallery",
                  "Check device permissions.",
                );
              }
            }}
          />
          <Text style={ui.meta}>
            Private evidence · JPG, PNG, WebP, MP4 or MOV up to 30 MB. Leave out
            card details and passwords.
          </Text>
          <Text style={ui.title}>Preferred solution</Text>
          <View style={ui.wrap}>
            {[
              "Contact me",
              "Track delivery",
              "Replacement",
              "Return",
              "Partial refund",
              "Full refund",
              "Review repair",
            ].map((x) => (
              <Btn
                key={x}
                light={solution !== x}
                label={x}
                onPress={() => want(x)}
              />
            ))}
          </View>
          <Text style={ui.meta}>
            Requests are subject to review. Submitting a report does not issue a
            refund.
          </Text>
          <Btn
            disabled={!issue || !solution || details.trim().length < 5 || busy}
            label={busy ? "Submitting…" : "Submit report"}
            onPress={submit}
          />
        </View>
      )}
    </Page>
  );
}
