#!/usr/bin/env bash
# Use a dedicated physical test phone and synthetic account. No counters are reset.
set -euo pipefail
umask 077
pkg=${1:-com.fixora.standalone}
[[ "$pkg" == com.fixora.standalone || "$pkg" == com.fixora.app ]]
command -v adb >/dev/null || { echo 'Install Android platform tools first'; exit 1; }
[[ $(adb get-state) == device ]]
[[ $(adb shell getprop ro.kernel.qemu | tr -d '\r') != 1 ]] || exit 1
uid=$(adb shell pm list packages -U "$pkg" | tr -d '\r' | awk -v p="package:$pkg" '$1==p {sub("uid:","",$2);print $2}')
[[ "$uid" =~ ^[0-9]+$ ]] || { echo 'Test app missing'; exit 1; }
dir=$(mktemp -d "${TMPDIR:-/tmp}/brelap-profile.XXXXXX")
echo "Local reports in $dir"
adb shell getprop ro.product.model > "$dir/model"
snapshot(){
  date -u > "$dir/$1.time"
  adb shell dumpsys battery > "$dir/$1.battery"
  adb shell dumpsys batterystats "$pkg" > "$dir/$1.energy"
  adb shell dumpsys meminfo "$pkg" > "$dir/$1.memory"
  adb shell dumpsys netstats detail | awk -v u="uid=$uid" '/ident=/{show=index($0,u " ")>0} show' > "$dir/$1.network"
}
component=$(adb shell cmd package resolve-activity --brief "$pkg" | tr -d '\r' | tail -1)
[[ "$component" == "$pkg/"* ]]
for attempt in 1 2 3; do
  adb shell am force-stop "$pkg"
  adb shell am start -W -n "$component" | tee "$dir/start-$attempt"
  sleep 6
done
snapshot before
read -rp "Run the same browsing, search, chat and playback sequence for ten minutes, then press Enter. "
snapshot after
adb shell dumpsys gfxinfo "$pkg" > "$dir/frames"
