import { CardBackdrop } from "../components/CardBackdrop";
import { useEffect, useState } from "react";
import { Text, TextInput, View, Alert } from "react-native";
import { useRouter } from "expo-router";
import * as Picker from "expo-image-picker";
import { Page, Btn, ui } from "../components/OrderKit";
import { Cover } from "../components/Academy";
import {
  uploadMediaFromUri,
  getPublicMediaUrl,
} from "../data/fixoraRepository";
import { supabase } from "../supabase";
export default function Teach() {
  const router = useRouter(),
    [allowed, allow] = useState<boolean>(),
    [scheduled, plan] = useState(false),
    [title, name] = useState(""),
    [desc, describe] = useState(""),
    [price, fee] = useState(""),
    [date, schedule] = useState(""),
    [cover, setCover] = useState<Picker.ImagePickerAsset>(),
    [video, setVideo] = useState<Picker.ImagePickerAsset>(),
    [busy, wait] = useState(false);
  useEffect(() => {
    supabase.rpc("can_teach").then(({ data }) => allow(!!data));
  }, []);
  async function choose(movie: boolean) {
    try {
      const r = await Picker.launchImageLibraryAsync({
        mediaTypes: movie ? ["videos"] : ["images"],
        quality: 0.86,
      });
      if (r.canceled) return;
      const a = r.assets[0];
      if (movie && (a.mimeType !== "video/mp4" || (a.fileSize || 0) > 50000000))
        return Alert.alert("Select an MP4 up to 50 MB");
      if (
        !movie &&
        !["image/jpeg", "image/png", "image/webp"].includes(a.mimeType || "")
      )
        return Alert.alert("Choose a JPEG, PNG or WebP cover");
      if (movie) setVideo(a);
      else setCover(a);
    } catch {
      Alert.alert("Unable to open gallery");
    }
  }
  async function publish() {
    if (!video || !cover || busy) return;
    const start = new Date(date.replace(" ", "T"));
    if (
      scheduled &&
      (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(date) ||
        !(start.getTime() > Date.now()))
    )
      return Alert.alert("Enter a future class time");
    if (
      title.trim().length < 3 ||
      desc.trim().length < 10 ||
      !/^\d+(\.\d{1,2})?$/.test(price) ||
      +price > 100000
    )
      return Alert.alert("Check the title, description and price");
    wait(true);
    try {
      const base = "lessons/" + Date.now(),
        c = await uploadMediaFromUri(
          "product-media",
          base + "." + cover.mimeType!.split("/")[1],
          cover.uri,
          cover.mimeType!,
        ),
        v = await uploadMediaFromUri(
          "academy-media",
          base + ".mp4",
          video.uri,
          "video/mp4",
        );
      const { data, error } = await supabase.rpc("publish_course", {
        headline: title,
        details: desc,
        fee: +price,
        cover: getPublicMediaUrl("product-media", c.path),
        video_path: v.path,
        minutes: Math.max(1, Math.ceil((video.duration || 0) / 60000)),
        starts: scheduled ? start.toISOString() : null,
      });
      if (error) throw error;
      router.replace(("/lesson?id=" + data) as never);
    } catch (e: any) {
      Alert.alert("Unable to publish", e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Page title="Create a course">
      {!allowed ? (
        <Text>
          {allowed === undefined
            ? "Checking account…"
            : "An approved seller or repairer account is required."}
        </Text>
      ) : (
        <View style={ui.card}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
          <View style={ui.row}>
            <Btn label="Course" light={scheduled} onPress={() => plan(false)} />
            <Btn label="Class" light={!scheduled} onPress={() => plan(true)} />
          </View>
          <Text style={ui.meta}>
            {scheduled
              ? "Students can enroll before your recorded class opens."
              : "Students can learn at their own pace."}
          </Text>
          {scheduled && (
            <>
              <Text style={ui.accent}>Local opening time</Text>
              <TextInput
                style={ui.field}
                value={date}
                onChangeText={schedule}
                placeholder="YYYY-MM-DD HH:mm"
              />
            </>
          )}
          <TextInput
            style={ui.field}
            value={title}
            maxLength={100}
            onChangeText={name}
            placeholder="Title"
          />
          <TextInput
            style={[ui.field, { minHeight: 108 }]}
            multiline
            maxLength={3000}
            value={desc}
            onChangeText={describe}
            placeholder="What will students learn?"
          />
          {cover && <Cover item={{ cover_url: cover.uri }} />}
          <Btn
            light
            label={cover ? "Change cover" : "Choose cover photo"}
            onPress={() => choose(false)}
          />
          <Btn
            light
            label={video ? "Replace video" : "Select private MP4 · 50 MB max"}
            onPress={() => choose(true)}
          />
          {video && (
            <Text style={ui.meta}>{video.fileName || "Video selected"}</Text>
          )}
          <TextInput
            style={ui.field}
            value={price}
            keyboardType="decimal-pad"
            onChangeText={fee}
            placeholder="Price in GH₵ · 0 for free"
          />
          <Text style={ui.meta}>
            Only publish content you have permission to sell. Paid content stays
            locked until checkout is available and payment is confirmed.
          </Text>
          <Btn
            disabled={!cover || !video || busy}
            label={
              busy
                ? "Uploading…"
                : scheduled
                  ? "Publish class"
                  : "Publish course"
            }
            onPress={publish}
          />
        </View>
      )}
    </Page>
  );
}
