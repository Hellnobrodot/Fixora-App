export const brands = {
  Phone: [
    "Apple",
    "Samsung",
    "Google",
    "Tecno",
    "Infinix",
    "itel",
    "Xiaomi",
    "Huawei",
    "OPPO",
    "Nokia",
    "OnePlus",
    "Motorola",
    "Other",
  ],
  Laptop: [
    "HP",
    "Lenovo",
    "Dell",
    "ASUS",
    "Acer",
    "Microsoft",
    "MSI",
    "Toshiba",
    "Other",
  ],
  MacBook: ["Apple"],
  Tablet: ["Apple", "Samsung", "Lenovo", "Huawei", "Amazon", "Xiaomi", "Other"],
};
export type Category = keyof typeof brands;
export const symptoms: Record<string, string[]> = {
  "Broken screen": [
    "Cracked glass",
    "Shattered display",
    "Black display",
    "Lines on screen",
    "Flickering",
    "Touch not working",
    "Ghost touch",
    "Dark spots or ink bleed",
    "Screen lifting",
    "Dim backlight",
    "Discolouration",
  ],
  Battery: [
    "Drains quickly",
    "Won't charge",
    "Swollen battery",
    "Overheating",
    "Random shutdowns",
    "Stuck percentage",
    "Battery not detected",
    "Battery replacement",
  ],
  "Charging port": [
    "Loose connection",
    "Not charging",
    "Port damaged",
    "Slow charging",
    "Only charges at an angle",
    "Cable stuck",
    "Moisture warning",
    "USB data not working",
  ],
  Camera: [
    "Blurry photos",
    "Camera won't open",
    "Flash not working",
    "Cracked lens",
    "Focus keeps shifting",
    "Front camera failure",
    "Rear camera failure",
    "Black preview",
  ],
  Speaker: [
    "No sound",
    "Low volume",
    "Distorted audio",
    "Microphone issue",
    "Earpiece failure",
    "Sound cuts out",
    "Headphone mode stuck",
  ],
  "Water damage": [
    "Phone got wet",
    "Liquid spill",
    "Liquid warning",
    "Corrosion",
    "Screen fogging",
    "No power after spill",
    "Audio issues after spill",
  ],
  Software: [
    "Boot loop",
    "Frozen screen",
    "Forgot passcode",
    "Apps crashing",
    "Update failed",
    "Slow performance",
    "Storage issue",
    "Backup or restore",
  ],
  Motherboard: [
    "No power",
    "Short circuit",
    "Overheating",
    "Intermittent fault",
    "No network",
    "Wi-Fi or Bluetooth failure",
    "Random restarts",
    "Damaged connector",
  ],
  "Other issue": [
    "Needs diagnosis",
    "Physical damage",
    "Intermittent issue",
    "Buttons not working",
    "Keyboard or trackpad",
    "Back cover damage",
  ],
};
export function optionsFor(issue: string, category: Category) {
  let choices = symptoms[issue] || symptoms["Other issue"];
  if (category === "Laptop" || category === "MacBook") {
    if (issue === "Broken screen")
      choices = [
        ...choices.filter((c) => !c.toLowerCase().includes("touch")),
        "Broken hinge",
        "Display cable fault",
        "External display only",
      ];
    if (issue === "Camera")
      choices = [
        "Webcam not detected",
        "Black preview",
        "Blurry video",
        "Camera won't open",
      ];
    if (issue === "Speaker")
      choices = choices.filter((c) => c !== "Earpiece failure");
  }
  if (category !== "Phone")
    choices = choices.filter((c) => c !== "Phone got wet");
  return [...choices, "Not sure", "Other"];
}
export function repairDetails(
  category: Category,
  brand: string,
  model: string,
  issue: string,
  choice: string,
  notes: string,
) {
  if (
    !brand.trim() ||
    !model.trim() ||
    !Object.prototype.hasOwnProperty.call(symptoms, issue) ||
    !optionsFor(issue, category).includes(choice) ||
    (choice === "Other" && !notes.trim())
  )
    return null;
  return {
    category,
    brand: brand.trim(),
    model: model.trim(),
    issue,
    issueDetails: [choice, notes.trim()].filter(Boolean).join(" — "),
  };
}
