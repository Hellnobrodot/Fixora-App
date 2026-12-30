import { exportReport } from "../components/RepairReport";
import { Pressable } from "../components/TouchFeedback";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View, Text, TextInput, Vibration } from "react-native";
import { Page, Btn, CopyId, Help, ui } from "../components/OrderKit";
import { supabase } from "../supabase";
import { useCachedRows } from "../data/screenCache";
import { Dialog } from "../components/Dialogs";
import { Scene } from "../components/Scene";
import { repairStatus as steps } from "../constants/repairStatus";
function bucket(s: string) {
  return ["requested", "matching"].includes(s)
    ? "Pending"
    : ["accepted", "diagnosing", "quoted"].includes(s)
      ? "Quotes"
      : ["ready", "not_fixed"].includes(s)
        ? "Results"
        : ["cancelled", "rejected", "completed"].includes(s)
          ? "Closed"
          : "Active";
}
export default function Repairs() {
  const { id, work } = useLocalSearchParams<{ id?: string; work?: string }>(),
    router = useRouter();
  const [rows, set, cached, uid] = useCachedRows<any>(
    "repair-orders:" + (id || work || "customer"),
  );
  const [filter, select] = useState(work ? "Pending" : "All"),
    [location, setLocation] = useState(""),
    [price, amount] = useState(""),
    [note, reason] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      let active = true;
      async function refresh() {
        let q = supabase
          .from("repair_requests")
          .select(
            "*,repair_reviews(rating,review),service_offers(low,high),customer:profiles!customer_id(username,full_name),provider:profiles!repairer_id(username,full_name)",
          )
          .order("created_at", { ascending: false });
        const { data, error } = await (id
          ? q.eq("id", id)
          : q.eq(work ? "repairer_id" : "customer_id", uid));
        if (active) {
          warn(error ? "Could not refresh repair orders." : "");
          if (data) set(data);
        }
      }
      refresh();
      const t = setInterval(refresh, 15000);
      return () => {
        active = false;
        clearInterval(t);
      };
    }, [id, uid, work, set]),
  );
  const pageRows = (filter: string) =>
    rows.filter((r) => id || filter === "All" || bucket(r.status) === filter);
  async function update(next: string) {
    if (busy) return;
    wait(true);
    try {
      const { data, error } = await supabase.rpc("repair_step", {
        job: id,
        next_state: ["Bus", "Rider"].includes(next) ? "handover" : next,
        amount:
          next === "approved"
            ? Number(
                rows[0]?.repairer_id === uid
                  ? rows[0]?.counter_amount
                  : rows[0]?.quoted_amount,
              )
            : ["quoted", "counter"].includes(next)
              ? Number(price)
              : null,
        explanation:
          next === "quoted"
            ? location
            : ["Bus", "Rider"].includes(next)
              ? next
              : ["rejected", "not_fixed"].includes(next)
                ? note
                : null,
      });
      if (error) throw error;
      set((old) => old.map((r) => ({ ...r, ...data })));
      amount("");
      reason("");
      Vibration.vibrate(16);
    } catch (e: any) {
      Dialog.alert("Could not update repair", e.message);
    } finally {
      wait(false);
    }
  }
  const action = (next: string, label: string, light = false) => (
    <Btn
      disabled={busy}
      label={label}
      light={light}
      onPress={() =>
        Dialog.alert(
          label,
          next === "ready"
            ? "Mark this device as fixed and notify the customer that it’s ready for collection?"
            : "This will update the order and notify the other person.",
          [
            { text: "Back" },
            { text: "Confirm", onPress: () => void update(next) },
          ],
        )
      }
    />
  );
  return (
    <Page
      title={
        id
          ? "Repair details"
          : work && filter === "Pending"
            ? "Pending repair orders"
            : "Repair orders"
      }
      items={
        id ? [] : ["All", "Pending", "Quotes", "Active", "Results", "Closed"]
      }
      value={filter}
      set={select}
    >
      {(filter: string) => {
        const visible = pageRows(filter);
        return (
          <>
            {!!error && <Text style={ui.meta}>{error}</Text>}
            {!visible.length && (
              <View style={[ui.card, { alignItems: "center" }]}>
                <Scene name="repair" width={140} />
                <Text style={ui.meta}>
                  {!cached
                    ? "Checking requests…"
                    : id
                      ? "Request unavailable"
                      : "No repairs in this view"}
                </Text>
              </View>
            )}
            {visible.map((r) => {
              const s = r.status,
                pro = r.repairer_id === uid,
                self = !!uid && pro && r.customer_id === uid,
                peer = pro
                  ? r.customer_id
                  : r.customer_id === uid
                    ? r.repairer_id
                    : null,
                fixed = s === "ready" || s === "completed",
                other = pro ? r.customer : r.provider,
                o = r.service_offers;
              return (
                <View key={r.id} style={ui.card}>
                  <Pressable
                    style={{ gap: 8 }}
                    onPress={() =>
                      !id && router.push(("/repair-orders?id=" + r.id) as never)
                    }
                  >
                    <Text style={ui.accent}>
                      {r.counter_amount
                        ? "Offer pending"
                        : s === "handover" &&
                            r.dispatch &&
                            r.dispatch !== "In person"
                          ? "On the way · " + r.dispatch
                          : s === "completed"
                            ? "Fixed · Completed"
                            : steps[s]}{" "}
                      · {new Date(r.created_at).toLocaleDateString()}
                    </Text>
                    <Text style={ui.title}>
                      {r.device_brand} {r.device_model}
                    </Text>
                    <Text style={ui.meta}>
                      {r.issue} {r.issue_details}
                    </Text>
                    {!!r.quoted_amount && (
                      <Text style={ui.title}>
                        Quote · {r.currency} {r.quoted_amount}
                      </Text>
                    )}
                    {!!r.counter_amount && (
                      <Text style={ui.accent}>
                        Customer offer · GH₵ {r.counter_amount}
                      </Text>
                    )}
                    {!!r.workshop && (
                      <Text selectable style={ui.meta}>
                        Workshop · {r.workshop}
                      </Text>
                    )}
                    {!!r.dispatch && (
                      <Text style={ui.meta}>Handover · {r.dispatch}</Text>
                    )}
                    {!!r.reason && (
                      <Text style={ui.meta}>Reason · {r.reason}</Text>
                    )}
                    {!id && <Text style={ui.accent}>Review request →</Text>}
                  </Pressable>
                  <CopyId value={r.id} />
                  {id && (
                    <>
                      {fixed && (
                        <Btn
                          label="Export printable report (HTML)"
                          onPress={() => void exportReport(r)}
                        />
                      )}
                      {self ? (
                        <Text style={ui.meta}>
                          This request lists your account as both customer and
                          repairer. It’s read-only. Choose another provider for
                          a new request.
                        </Text>
                      ) : (
                        <>
                          {!!other && !!peer && (
                            <Btn
                              light
                              label={
                                (pro ? "Customer" : "Provider") +
                                " · " +
                                (other.full_name || other.username)
                              }
                              onPress={() =>
                                router.push(("/profile/" + peer) as never)
                              }
                            />
                          )}
                          {pro && bucket(s) === "Pending" && (
                            <>
                              {action("accepted", "Accept request")}
                              <TextInput
                                style={ui.field}
                                placeholder="Reason if declining"
                                maxLength={500}
                                value={note}
                                onChangeText={reason}
                              />
                              {action("rejected", "Decline request", true)}
                            </>
                          )}
                          {pro &&
                            (["accepted", "diagnosing"].includes(s) ||
                              !!r.counter_amount) && (
                              <>
                                {!!o?.low && (
                                  <Btn
                                    light
                                    label={
                                      "Use listed price · GH₵ " +
                                      o.low +
                                      (o.high ? " – " + o.high : "")
                                    }
                                    onPress={() => amount(String(o.low))}
                                  />
                                )}
                                <TextInput
                                  style={ui.field}
                                  placeholder="Repair price in GH₵"
                                  keyboardType="decimal-pad"
                                  value={price}
                                  onChangeText={amount}
                                />
                                {!!r.counter_amount &&
                                  action(
                                    "approved",
                                    "Accept GH₵ " + r.counter_amount,
                                  )}
                                <TextInput
                                  style={ui.field}
                                  placeholder="Workshop address or GhanaPost GPS"
                                  value={location}
                                  onChangeText={setLocation}
                                  maxLength={250}
                                />
                                <Text style={ui.meta}>
                                  Shared when you agree on a price. Leave blank
                                  to use your service area.
                                </Text>
                                {action(
                                  "quoted",
                                  r.counter_amount
                                    ? "Send revised quote"
                                    : "Send quote",
                                )}
                                <TextInput
                                  style={ui.field}
                                  placeholder="Reason if declining"
                                  maxLength={500}
                                  value={note}
                                  onChangeText={reason}
                                />
                                {action("rejected", "Decline request", true)}
                              </>
                            )}
                          {!pro && s === "quoted" && (
                            <>
                              {action("approved", "Approve quote")}
                              {!r.counter_amount && (
                                <>
                                  <TextInput
                                    style={ui.field}
                                    placeholder="Your best offer in GH₵"
                                    keyboardType="decimal-pad"
                                    value={price}
                                    onChangeText={amount}
                                  />
                                  {action("counter", "Make an offer", true)}
                                </>
                              )}
                            </>
                          )}
                          {!pro && s === "approved" && (
                            <>
                              <Text style={ui.title}>
                                How will you send your device?
                              </Text>
                              <Btn
                                label="Book Fixora Delivery"
                                onPress={() =>
                                  router.push(
                                    ("/delivery?repair=" + id) as never,
                                  )
                                }
                              />
                              {action("Bus", "Sent by bus", true)}
                              {action("Rider", "Sent with a rider", true)}
                              {action("handover", "Hand over in person", true)}
                            </>
                          )}
                          {!pro &&
                            [
                              "requested",
                              "matching",
                              "accepted",
                              "quoted",
                              "approved",
                              "diagnosing",
                            ].includes(s) &&
                            action(
                              "cancelled",
                              s === "quoted"
                                ? "Decline quote"
                                : "Cancel request",
                              true,
                            )}
                          {pro &&
                            ["delivery", "handover"].includes(s) &&
                            action("received", "Confirm device received")}
                          {pro &&
                            s === "received" &&
                            action("in_progress", "Start fixing")}
                          {pro && s === "in_progress" && (
                            <>
                              {action("ready", "Mark as fixed")}
                              <TextInput
                                multiline
                                maxLength={1000}
                                style={ui.field}
                                placeholder="If not fixed, explain why"
                                value={note}
                                onChangeText={reason}
                              />
                              {action("not_fixed", "Mark as not fixed", true)}
                            </>
                          )}
                          {s === "ready" && (
                            <Text style={ui.meta}>
                              {pro
                                ? "Awaiting customer confirmation of return."
                                : "Your device is fixed and ready for collection. Confirm once you have it back."}
                            </Text>
                          )}
                          {!pro &&
                            s === "ready" &&
                            action("completed", "Confirm device returned")}
                          {!pro && s === "delivery" && (
                            <Btn
                              light
                              label="View deliveries"
                              onPress={() => router.push("/delivery")}
                            />
                          )}
                          {!!peer && peer !== uid && (
                            <Btn
                              light
                              label={
                                pro ? "Message customer" : "Message provider"
                              }
                              onPress={() =>
                                router.push({
                                  pathname: "/chat",
                                  params: { messageTo: peer },
                                })
                              }
                            />
                          )}
                        </>
                      )}
                      {!pro &&
                        s === "completed" &&
                        (r.repair_reviews?.length ? (
                          <Text style={ui.accent}>
                            Thank you · {r.repair_reviews[0].rating}/5
                          </Text>
                        ) : (
                          <Feedback row={r} />
                        ))}
                      <Help id={r.id} kind="repair" />
                    </>
                  )}
                </View>
              );
            })}
          </>
        );
      }}
    </Page>
  );
}

function Feedback({ row }: { row: any }) {
  const [rating, rate] = useState(0),
    [review, write] = useState(""),
    [busy, wait] = useState(false),
    [sent, done] = useState(false);
  if (sent) return <Text style={ui.accent}>Thanks for your feedback</Text>;
  return (
    <>
      <Text style={ui.title}>How was your repair?</Text>
      <View style={{ flexDirection: "row" }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Pressable
            key={i}
            accessibilityLabel={i + " stars"}
            onPress={() => rate(i)}
          >
            <Text
              style={{
                fontSize: 32,
                paddingHorizontal: 5,
                color: i <= rating ? "#2563eb" : "#c6cfdf",
              }}
            >
              ★
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        style={ui.field}
        value={review}
        onChangeText={write}
        maxLength={500}
        placeholder="Leave a note or say thanks"
      />
      <Btn
        label="Send feedback"
        disabled={busy || !rating}
        onPress={async () => {
          wait(true);
          const { error } = await supabase.from("repair_reviews").insert({
            repair_request_id: row.id,
            customer_id: row.customer_id,
            repairer_id: row.repairer_id,
            rating,
            review: review.trim(),
          });
          wait(false);
          if (error) Dialog.alert("Could not send feedback", error.message);
          else done(true);
        }}
      />
    </>
  );
}
