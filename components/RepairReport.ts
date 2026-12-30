import { Platform, Share } from "react-native";
import * as Files from "expo-file-system/legacy";
import { Dialog } from "./Dialogs";

type Job = {
  id: string;
  status: string;
  customer?: { username: string };
  provider?: { username: string };
  device_brand: string;
  device_model: string;
  issue: string;
  issue_details?: string;
  currency: string;
  quoted_amount?: number;
  updated_at: string;
};

function escape(value: unknown) {
  return String(value ?? "—")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function reportHtml(job: Job) {
  if (!["ready", "completed"].includes(job.status))
    throw Error("Repair is not fixed");
  const rows = [
    ["Job ID", job.id],
    ["Last updated", new Date(job.updated_at).toLocaleString()],
    ["Customer", job.customer?.username],
    ["Repairer", job.provider?.username],
    ["Device", [job.device_brand, job.device_model].filter(Boolean).join(" ")],
    ["Issue", [job.issue, job.issue_details].filter(Boolean).join(" · ")],
    [
      "Quoted amount",
      job.quoted_amount == null ? "—" : job.currency + " " + job.quoted_amount,
    ],
  ];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Brelap repair completion report</title>
<style>body{font:16px/1.5 sans-serif;color:#14273b;max-width:700px;margin:auto;padding:5%}
strong{color:#086646}dt{font-weight:bold;border-top:1px solid #ccd6db;padding-top:10px}dd{margin:0 0 14px;overflow-wrap:anywhere;white-space:pre-wrap}
@media print{button{display:none}}</style>
<body>BRELAP<h1>Repair completion report</h1>
<strong>Fixed · ${job.status === "ready" ? "Ready for collection" : "Return confirmed"}</strong>
<dl>${rows.map(([key, value]) => `<dt>${key}</dt><dd>${escape(value)}</dd>`).join("")}</dl>
<button onclick="window.print()">Print or save as PDF</button></body></html>`;
}

export async function exportReport(job: Job) {
  try {
    const html = reportHtml(job);
    const name = "Brelap-repair-" + job.id;
    if (Platform.OS === "android") {
      const storage = Files.StorageAccessFramework;
      const folder = await storage.requestDirectoryPermissionsAsync();
      if (!folder.granted) return;
      const uri = await storage.createFileAsync(
        folder.directoryUri,
        name,
        "text/html",
      );
      await Files.writeAsStringAsync(uri, html);
      Dialog.alert(
        "Report saved",
        "Open the HTML file in your chosen folder with a browser to print or save as PDF.",
      );
    } else if (Platform.OS === "web") {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
      link.download = name + ".html";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } else {
      const url = Files.cacheDirectory + name + ".html";
      await Files.writeAsStringAsync(url, html);
      await Share.share({ url });
    }
  } catch {
    Dialog.alert(
      "Report unavailable",
      "Could not export the repair report. Please try again.",
    );
  }
}
