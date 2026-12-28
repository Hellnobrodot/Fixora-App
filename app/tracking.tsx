import {read,save,currentAccount} from "../data/device"
import {useEffect as useStoreResult} from "react"
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { colors } from "../constants/theme";
import { IconButton } from "../components/IconButton";
import {
  getRepairRequest,
  subscribeRepairRequest,
} from "../data/fixoraRepository";

import { Redirect } from "expo-router";
export default function Tracking() {
  const { requestId } = useLocalSearchParams<{ requestId?: string }>();
  return requestId ? (
    <RepairRequestTracking requestId={requestId} />
  ) : (
    <Redirect href="/delivery" />
  );
}
function RepairRequestTracking({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [request, setRequest] = useState<any>(()=>read<any>("track:"+requestId)||null);
  const uid=currentAccount();useStoreResult(()=>{if(request)save("track:"+requestId,request,uid)},[request,uid,"track:"+requestId])
  const [loading, setLoading] = useState(!request);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeRepairRequest(requestId, (row) => {
        if (active) {
          setRequest(row);
          setError("");
        }
      });
    } catch {}
    getRepairRequest(requestId)
      .then((row) => {
        if (!active) return;
        if (!row)
          setError("This repair request is unavailable for your account.");
        else {
          setRequest(row);
          setError("");
        }
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load this repair request.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [requestId]);
  const status = request?.status
    ? String(request.status).replace(/[_-]/g, " ")
    : "";
  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.ink }}
    >
      <View style={{ flex: 1, padding: 22 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={{ color: "#fff", fontSize: 19, fontWeight: "900" }}>
            Repair request
          </Text>
        </View>
        <View
          style={{
            marginTop: 26,
            padding: 20,
            borderRadius: 22,
            backgroundColor: "#252525",
          }}
        >
          {loading ? <ActivityIndicator color={colors.blue} /> : null}
          {error ? (
            <Text
              accessibilityRole="alert"
              style={{ color: "#FF9B9B", fontSize: 14 }}
            >
              {error}
            </Text>
          ) : null}
          {request ? (
            <>
              <Text
                style={{
                  color: "#A9C9FF",
                  fontSize: 10,
                  fontWeight: "900",
                  letterSpacing: 1,
                }}
              >
                CURRENT STATUS
              </Text>
              <Text
                style={{
                  color: "#fff",
                  fontSize: 23,
                  fontWeight: "900",
                  marginTop: 8,
                  textTransform: "capitalize",
                }}
              >
                {status || "Status unavailable"}
              </Text>
              <Text style={{ color: "#aaa", fontSize: 12, marginTop: 10 }}>
                Request {String(request.id)}
              </Text>
              <View
                style={{
                  height: 1,
                  backgroundColor: "#444",
                  marginVertical: 16,
                }}
              />
              {request.device_category || request.device_model ? (
                <Text style={{ color: "#fff", fontSize: 13, marginTop: 5 }}>
                  {[
                    request.device_brand,
                    request.device_model,
                    request.device_category,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ) : null}
              {request.issue ? (
                <Text style={{ color: "#ccc", fontSize: 13, marginTop: 8 }}>
                  {String(request.issue)}
                </Text>
              ) : null}
              {request.issue_details ? (
                <Text style={{ color: "#aaa", fontSize: 12, marginTop: 5 }}>
                  {String(request.issue_details)}
                </Text>
              ) : null}
              {request.updated_at || request.created_at ? (
                <Text style={{ color: "#888", fontSize: 10, marginTop: 16 }}>
                  Last saved: {String(request.updated_at || request.created_at)}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
