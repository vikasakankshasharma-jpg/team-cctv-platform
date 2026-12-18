/**
 * @file secure-easy/lib/vendor/spec-brain.ts
 * @description Canonical Specification Badge & System Knowledge Brain registry.
 * Maps vendor specification badges (e.g. "ColorVu", "HD", "PoE", "Two-Way Audio")
 * to structured metadata: Nature, Applicable Categories, Canonical Feature Keys,
 * Detection Aliases (₹0 regex matching), Where Used, System/Hardware Impact, and
 * Layman Customer Tooltips.
 */

export type SpecNature =
  | "transmission"
  | "imaging"
  | "body_placement"
  | "audio"
  | "storage_power"
  | "analytics"
  | "physical"
  | "other";

export type SpecUsageScope =
  | "auto_detect"
  | "pricing_engine"
  | "customer_catalog"
  | "installer_bom"
  | "ai_optimizer";

export interface SpecKnowledgeEntry {
  id: string;
  spec_name: string;
  nature: SpecNature;
  categories: string[];
  aliases: string[];
  maps_to_feature?: string;
  where_used: SpecUsageScope[];
  product_impact: string;
  related_categories?: string[];
  customer_tooltip_en?: string;
  customer_tooltip_hi?: string;
  is_builtin?: boolean;
  updated_at?: string;
}

export interface SpecNatureMeta {
  id: SpecNature;
  label: string;
  labelHi: string;
  badgeClass: string;
  dotClass: string;
}

export const SPEC_NATURE_META: Record<SpecNature, SpecNatureMeta> = {
  transmission: {
    id: "transmission",
    label: "Transmission & Topology",
    labelHi: "तकनीक व कनेक्शन",
    badgeClass:
      "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
    dotClass: "bg-indigo-500",
  },
  imaging: {
    id: "imaging",
    label: "Imaging & Night Vision",
    labelHi: "कैमरा क्लैरिटी व नाइट विज़न",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30",
    dotClass: "bg-amber-500",
  },
  body_placement: {
    id: "body_placement",
    label: "Body Type & Placement",
    labelHi: "बॉडी व लगाने की जगह",
    badgeClass:
      "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    dotClass: "bg-emerald-500",
  },
  audio: {
    id: "audio",
    label: "Audio & Deterrence",
    labelHi: "ऑडियो, माइक व सायरन",
    badgeClass:
      "bg-pink-500/12 text-pink-700 dark:text-pink-300 border-pink-500/30",
    dotClass: "bg-pink-500",
  },
  storage_power: {
    id: "storage_power",
    label: "Storage, Power & Ports",
    labelHi: "स्टोरेज, पावर व पोर्ट",
    badgeClass:
      "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30",
    dotClass: "bg-sky-500",
  },
  analytics: {
    id: "analytics",
    label: "Smart AI & Motion",
    labelHi: "स्मार्ट अलर्ट व AI",
    badgeClass:
      "bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/30",
    dotClass: "bg-purple-500",
  },
  physical: {
    id: "physical",
    label: "Cabling & Build Grade",
    labelHi: "केबल व मज़बूती",
    badgeClass:
      "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/30",
    dotClass: "bg-teal-500",
  },
  other: {
    id: "other",
    label: "General Specification",
    labelHi: "अन्य विशेषता",
    badgeClass:
      "bg-zinc-500/12 text-zinc-700 dark:text-zinc-300 border-zinc-500/30",
    dotClass: "bg-zinc-500",
  },
};

export const SPEC_USAGE_OPTIONS: {
  id: SpecUsageScope;
  label: string;
  description: string;
}[] = [
  {
    id: "auto_detect",
    label: "Zero-Cost Auto Detect",
    description: "Title keywords पढ़कर ₹0 खर्च में अपने-आप बैज लगाए",
  },
  {
    id: "pricing_engine",
    label: "Pricing & Compatibility",
    description: "Quotation Engine को सही DVR/NVR, Switch, Cable चुनने में मदद करे",
  },
  {
    id: "customer_catalog",
    label: "Customer Catalog & Guide",
    description: "ग्राहक के फ़िल्टर बटन और Feature Guide में काम आए",
  },
  {
    id: "installer_bom",
    label: "Installer / BOM Checklist",
    description: "इंस्टॉलर को फिटिंग व एक्सेसरी नियम दिखाए",
  },
  {
    id: "ai_optimizer",
    label: "Spec Optimizer / Audit",
    description: "पुराने प्रोडक्ट्स को स्कैन करके कमियां ढूंढे",
  },
];

export const CANONICAL_CUSTOMER_FEATURES: {
  key: string;
  label: string;
  hint: string;
}[] = [
  { key: "", label: "Display Badge Only (कोई अलग फ़िल्टर नहीं)", hint: "सिर्फ प्रोडक्ट स्पेसिफिकेशन और ब्रेन नॉलेज के लिए" },
  { key: "color", label: "Color Night Vision (color)", hint: "रात में रंगीन वीडियो (ColorVu / Full Color / Starlight)" },
  { key: "mic", label: "Built-in Audio Mic (mic)", hint: "आवाज़ रिकॉर्डिंग वाला कैमरा" },
  { key: "2-way", label: "2-Way Talk / Speaker (2-way)", hint: "मोबाइल से बोलकर बात करने वाला कैमरा" },
  { key: "ptz", label: "360° PTZ / Motorized Zoom (ptz)", hint: "घूमने और ज़ूम करने वाला कैमरा" },
  { key: "pt", label: "Pan & Tilt Indoor/Outdoor (pt)", hint: "ऐप से घूमने वाला स्मार्ट कैमरा" },
  { key: "wifi", label: "Wireless Wi-Fi (wifi)", hint: "बिना वीडियो तार Wi-Fi पर चलने वाला" },
  { key: "4g", label: "4G SIM Cellular (4g)", hint: "सीधे Jio/Airtel 4G सिम से चलने वाला" },
  { key: "poe", label: "PoE Network Power (poe)", hint: "एक ही CAT6 केबल से बिजली और वीडियो" },
  { key: "bullet", label: "Outdoor Bullet Shape (bullet)", hint: "बाहरी गेट/दीवार के लिए लंबा कैमरा" },
  { key: "dome", label: "Indoor Dome Shape (dome)", hint: "अंदर छत पर लगने वाला गोल कैमरा" },
  { key: "outdoor", label: "Weatherproof Outdoor (outdoor)", hint: "धूप व बारिश सुरक्षित बाहरी कैमरा" },
  { key: "indoor", label: "Indoor Use (indoor)", hint: "कमरे या दुकान के अंदर लगाने वाला" },
  { key: "sd_slot", label: "MicroSD Card Slot (sd_slot)", hint: "कैमरे में सीधे मेमोरी कार्ड लगाने की सुविधा" },
  { key: "metal_body", label: "Heavy Metal Body (metal_body)", hint: "मज़बूत मेटल बॉडी वाला कैमरा" },
  { key: "varifocal", label: "Varifocal Adjustable Lens (varifocal)", hint: "दूर/पास फोकस सेट होने वाला लेंस" },
  { key: "siren", label: "Siren / Active Deterrence (siren)", hint: "सायरन और फ्लैश लाइट अलार्म" },
  { key: "solar", label: "Solar Powered (solar)", hint: "सोलर पैनल व बैटरी से चलने वाला" },
  { key: "dual_lens", label: "Dual / Multi-Lens (dual_lens)", hint: "एक साथ दो कोण देखने वाला डबल लेंस कैमरा" },
];

export const SYSTEM_CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All Categories" },
  { value: "cctv_camera", label: "CCTV Camera" },
  { value: "recorder", label: "Recorder (DVR / NVR)" },
  { value: "storage", label: "Storage (HDD / MicroSD)" },
  { value: "power_device", label: "Power & PoE (SMPS / Switch)" },
  { value: "cable", label: "CCTV Cables (3+1 / CAT6)" },
  { value: "connector", label: "Connectors (BNC / DC / RJ45)" },
  { value: "network", label: "Network / Router / Switch" },
  { value: "rack", label: "Rack & Cabinet" },
  { value: "display", label: "Monitor / Display" },
  { value: "camera_mount", label: "Mounts & PVC Box" },
  { value: "hdmi_cable", label: "HDMI Cable" },
  { value: "accessories", label: "Accessories" },
];

export function normalizeSpecDocId(name: string): string {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");
}

function entry(
  spec_name: string,
  nature: SpecNature,
  categories: string[],
  aliases: string[],
  where_used: SpecUsageScope[],
  product_impact: string,
  opts?: {
    maps_to_feature?: string;
    related_categories?: string[];
    customer_tooltip_en?: string;
    customer_tooltip_hi?: string;
  }
): SpecKnowledgeEntry {
  return {
    id: normalizeSpecDocId(spec_name),
    spec_name,
    nature,
    categories,
    aliases,
    where_used,
    product_impact,
    maps_to_feature: opts?.maps_to_feature || "",
    related_categories: opts?.related_categories || [],
    customer_tooltip_en: opts?.customer_tooltip_en,
    customer_tooltip_hi: opts?.customer_tooltip_hi,
    is_builtin: true,
  };
}

export const BUILTIN_SPEC_BRAIN: SpecKnowledgeEntry[] = [
  // ── Transmission & Topology ──
  entry(
    "HD",
    "transmission",
    ["cctv_camera", "recorder", "cable", "connector", "power_device"],
    ["hd", "analog", "tvi", "cvi", "ahd", "turbo hd", "hdcvi"],
    ["auto_detect", "pricing_engine", "customer_catalog", "installer_bom"],
    "HD Analog topology: Cameras must pair strictly with an HD DVR, 12V SMPS, BNC+DC pins, and 3+1 Coaxial or CAT6 cable (never NVR or PoE switch).",
    {
      related_categories: ["recorder", "power_device", "cable", "connector"],
      customer_tooltip_en: "Standard wired coaxial CCTV system — reliable, zero internet lag, great value.",
      customer_tooltip_hi: "तार वाला पारंपरिक HD सिस्टम — भरोसेमंद और किफायती विकल्प।",
    }
  ),
  entry(
    "IP",
    "transmission",
    ["cctv_camera", "recorder", "network", "power_device", "cable", "connector"],
    ["ip", "network camera", "onvif", "ip camera"],
    ["auto_detect", "pricing_engine", "customer_catalog", "installer_bom"],
    "Digital IP topology: Requires NVR, PoE Switch (or PoE NVR), CAT6 cable, and RJ45 connectors (never DVR, 12V SMPS, or 3+1 coaxial).",
    {
      related_categories: ["recorder", "power_device", "network", "cable", "connector"],
      customer_tooltip_en: "Digital network CCTV over CAT6 LAN cable with razor-sharp clarity and smart AI.",
      customer_tooltip_hi: "CAT6 नेटवर्क केबल पर चलने वाला डिजिटल IP सिस्टम — सबसे साफ पिक्चर और स्मार्ट फीचर्स।",
    }
  ),
  entry(
    "WiFi",
    "transmission",
    ["cctv_camera", "network", "storage"],
    ["wifi", "wi-fi", "wireless", "smart wifi"],
    ["auto_detect", "pricing_engine", "customer_catalog", "installer_bom"],
    "Standalone wireless camera: Uses dedicated MicroSD storage per camera (no DVR/NVR required unless NVR-paired); needs nearby Wi-Fi router & 5V/12V power point.",
    {
      maps_to_feature: "wifi",
      related_categories: ["storage", "network"],
      customer_tooltip_en: "Works wirelessly over your Wi-Fi without long video cables.",
      customer_tooltip_hi: "बिना लंबी वीडियो केबल के सीधे आपके Wi-Fi पर चलता है।",
    }
  ),
  entry(
    "4G",
    "transmission",
    ["cctv_camera", "network", "storage"],
    ["4g", "lte", "4g sim", "sim card"],
    ["auto_detect", "pricing_engine", "customer_catalog", "installer_bom"],
    "Standalone cellular 4G camera: Uses Jio/Airtel 4G SIM + dedicated MicroSD card; works with zero broadband/Wi-Fi and zero DVR/NVR.",
    {
      maps_to_feature: "4g",
      related_categories: ["storage"],
      customer_tooltip_en: "Uses a direct 4G SIM card — works anywhere without broadband Wi-Fi.",
      customer_tooltip_hi: "सीधे 4G सिम कार्ड से चलता है — बिना ब्रॉडबैंड/Wi-Fi के खेत, गोदाम या साइट के लिए।",
    }
  ),
  entry(
    "PoE",
    "transmission",
    ["cctv_camera", "recorder", "power_device", "network"],
    ["poe", "power over ethernet", "802.3af", "802.3at"],
    ["auto_detect", "pricing_engine", "installer_bom"],
    "Power over Ethernet: Carries data + power over a single CAT6 cable via PoE Switch or PoE NVR; eliminates separate 12V SMPS & DC power pins.",
    {
      maps_to_feature: "poe",
      related_categories: ["power_device", "network", "cable", "connector"],
      customer_tooltip_en: "Single network cable handles both power and high-definition video cleanly.",
      customer_tooltip_hi: "एक ही केबल से बिजली और वीडियो दोनों जाते हैं, तारों का झंझट कम रहता है।",
    }
  ),
  entry(
    "Hybrid",
    "transmission",
    ["recorder", "cctv_camera"],
    ["hybrid", "xvr", "tribrid", "5-in-1"],
    ["auto_detect", "pricing_engine"],
    "Multi-signal recorder/system supporting existing analog HD cameras alongside IP expansion channels on the same recorder.",
    {
      related_categories: ["cctv_camera", "recorder"],
    }
  ),
  entry(
    "Common",
    "transmission",
    ["storage", "cable", "rack", "display", "hdmi_cable", "accessories", "camera_mount"],
    ["common", "universal"],
    ["pricing_engine"],
    "Cross-topology universal component compatible across HD, IP, and Wireless quotations.",
    {
      related_categories: ["all"],
    }
  ),

  // ── Imaging & Night Vision ──
  entry(
    "ColorVu",
    "imaging",
    ["cctv_camera"],
    ["colorvu", "full color", "full-color", "night color", "color night", "color vu"],
    ["auto_detect", "pricing_engine", "customer_catalog", "ai_optimizer"],
    "24/7 full-color night vision imaging (Hikvision ColorVu / CP Plus Full-Color / Dahua Full-Color class). Enables customer 'color' filter.",
    {
      maps_to_feature: "color",
      customer_tooltip_en: "Records vivid full-color video even in pitch darkness instead of black & white.",
      customer_tooltip_hi: "अंधेरी रात में भी ब्लैक-एंड-व्हाइट की जगह बिल्कुल रंगीन वीडियो रिकॉर्ड करता है।",
    }
  ),
  entry(
    "Dual Light",
    "imaging",
    ["cctv_camera"],
    ["dual light", "smart dual", "smart light", "hybrid light"],
    ["auto_detect", "pricing_engine", "customer_catalog", "ai_optimizer"],
    "Uses discreet IR at night and switches on warm LED automatically when motion is detected for full-color capture. Enables customer 'color' filter.",
    {
      maps_to_feature: "color",
      customer_tooltip_en: "Stays discreet in IR mode and turns on warm light automatically when someone approaches.",
      customer_tooltip_hi: "आमतौर पर बिना रोशनी के रिकॉर्ड करता है और हलचल दिखते ही लाइट जलाकर रंगीन फोटो लेता है।",
    }
  ),
  entry(
    "Starlight",
    "imaging",
    ["cctv_camera"],
    ["starlight", "low light", "super starlight"],
    ["auto_detect", "customer_catalog", "ai_optimizer"],
    "High-sensitivity low-light sensor that preserves color in dim street light without harsh spotlights. Enables 'color' filter.",
    {
      maps_to_feature: "color",
      customer_tooltip_en: "Captures bright color detail under dim streetlamps without glaring spotlights.",
      customer_tooltip_hi: "हल्की स्ट्रीट लाइट में भी बिना तेज बल्ब के साफ रंगीन वीडियो देता है।",
    }
  ),
  entry(
    "WDR",
    "imaging",
    ["cctv_camera"],
    ["wdr", "true wdr", "wide dynamic", "dwdr"],
    ["auto_detect", "ai_optimizer"],
    "Balances bright sunlight glare and dark shadows at glass entrances, gates, and shop fronts.",
    {
      customer_tooltip_en: "Prevents dark faces when someone stands in front of a bright doorway or sunlight.",
      customer_tooltip_hi: "तेज धूप या दरवाजे के सामने खड़े व्यक्ति का चेहरा काला नहीं पड़ने देता।",
    }
  ),
  entry(
    "2MP",
    "imaging",
    ["cctv_camera", "recorder"],
    ["2mp", "1080p", "2.4mp", "full hd"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "2MP Full HD (1080p) clarity tier. Paired with H.265/H.265+ bitrates for storage backup calculation.",
    { related_categories: ["recorder", "storage"] }
  ),
  entry(
    "3MP",
    "imaging",
    ["cctv_camera", "recorder"],
    ["3mp", "2k"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "3MP Super HD clarity tier, commonly found in smart Wi-Fi & 4G cameras.",
    { related_categories: ["storage"] }
  ),
  entry(
    "4MP",
    "imaging",
    ["cctv_camera", "recorder"],
    ["4mp", "2k quad", "qhd"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "4MP Quad HD resolution tier for high-detail IP networks.",
    { related_categories: ["recorder", "storage"] }
  ),
  entry(
    "5MP",
    "imaging",
    ["cctv_camera", "recorder"],
    ["5mp", "3k", "5m"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "5MP Ultra HD resolution tier. Requires compatible 5MP-lite/5MP DVR or NVR and slightly higher storage allocation.",
    { related_categories: ["recorder", "storage"] }
  ),
  entry(
    "8MP",
    "imaging",
    ["cctv_camera", "recorder", "display"],
    ["8mp", "4k", "uhd"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "8MP / 4K Ultra clarity tier for vehicle number plates and cash counters; requires 4K-capable NVR/DVR and higher storage.",
    { related_categories: ["recorder", "storage", "display"] }
  ),

  // ── Body Type & Placement ──
  entry(
    "Bullet",
    "body_placement",
    ["cctv_camera"],
    ["bullet"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "Long outdoor cylindrical housing with weatherproof rain visor. Matches 'bullet' outdoor camera slot.",
    {
      maps_to_feature: "bullet",
      customer_tooltip_en: "Weatherproof long-shape outdoor camera — visible deterrent for gates and walls.",
      customer_tooltip_hi: "बाहर गेट, गली और दीवार पर लगने वाला धूप-बारिश सुरक्षित लंबा कैमरा।",
    }
  ),
  entry(
    "Dome",
    "body_placement",
    ["cctv_camera"],
    ["dome", "turret", "eyeball"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "Compact ceiling-mounted dome/turret camera. Matches 'dome' indoor camera slot.",
    {
      maps_to_feature: "dome",
      customer_tooltip_en: "Neat, compact round camera designed for ceilings inside shops, offices, and rooms.",
      customer_tooltip_hi: "कमरे, ऑफिस या दुकान की छत पर लगने वाला साफ-सुथरा गोल कैमरा।",
    }
  ),
  entry(
    "Outdoor",
    "body_placement",
    ["cctv_camera", "cable"],
    ["outdoor", "ip67", "ip66", "weatherproof"],
    ["auto_detect", "pricing_engine", "customer_catalog", "installer_bom"],
    "Rain and dust resistant outdoor rated hardware; typically pairs with PVC Junction Box and waterproof tape during installation.",
    {
      maps_to_feature: "outdoor",
      related_categories: ["camera_mount"],
      customer_tooltip_en: "Sealed against heavy monsoon rain, dust, and extreme summer heat.",
      customer_tooltip_hi: "भारी बारिश, धूल और तेज गर्मी में बाहर लगने के लिए पूरी तरह सुरक्षित।",
    }
  ),
  entry(
    "Indoor",
    "body_placement",
    ["cctv_camera"],
    ["indoor"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "Designed for sheltered indoor rooms, corridors, cash counters, and offices.",
    { maps_to_feature: "indoor" }
  ),
  entry(
    "PTZ",
    "body_placement",
    ["cctv_camera"],
    ["ptz", "pan tilt zoom", "speed dome"],
    ["auto_detect", "pricing_engine", "customer_catalog", "installer_bom"],
    "Motorized 360° Pan-Tilt-Zoom camera controlled from mobile app; often consumes higher 12V/24V amperage and needs sturdy wall/pole mount.",
    {
      maps_to_feature: "ptz",
      related_categories: ["power_device", "camera_mount"],
      customer_tooltip_en: "Rotates 360° remotely from your mobile phone and zooms into distant targets.",
      customer_tooltip_hi: "मोबाइल ऐप से 360° घूमने और दूर तक ज़ूम करने वाला कैमरा।",
    }
  ),
  entry(
    "PT",
    "body_placement",
    ["cctv_camera"],
    ["pan tilt", "pan & tilt", "smart pt"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "Smart motorized Pan & Tilt camera (digital zoom, 360° sweep) for Wi-Fi / 4G coverage.",
    { maps_to_feature: "pt" }
  ),
  entry(
    "Dual Lens",
    "body_placement",
    ["cctv_camera"],
    ["dual lens", "dual-lens", "double lens", "multi-lens"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "Single housing with 2 camera lenses (fixed wide overview + rotating PT). Check NVR channel count & dual recording stream storage impact.",
    {
      maps_to_feature: "dual_lens",
      related_categories: ["recorder", "storage"],
    }
  ),
  entry(
    "IP67",
    "body_placement",
    ["cctv_camera"],
    ["ip67"],
    ["auto_detect", "customer_catalog"],
    "Industrial IP67 waterproof & dustproof sealing.",
    { maps_to_feature: "outdoor" }
  ),
  entry(
    "Metal Body",
    "physical",
    ["cctv_camera", "rack"],
    ["metal body", "full metal", "aluminium body", "vandal"],
    ["auto_detect", "customer_catalog", "ai_optimizer"],
    "Heavy-duty metal enclosure resistant to heat and physical tampering.",
    { maps_to_feature: "metal_body" }
  ),
  entry(
    "Varifocal",
    "imaging",
    ["cctv_camera"],
    ["varifocal", "motorized zoom", "2.8-12mm"],
    ["auto_detect", "customer_catalog"],
    "Adjustable focal length (e.g., 2.8–12mm) to zoom narrow corridors or read gates cleanly.",
    { maps_to_feature: "varifocal" }
  ),

  // ── Audio & Deterrence ──
  entry(
    "Audio",
    "audio",
    ["cctv_camera", "recorder"],
    ["audio", "mic", "built-in mic", "with audio", "aoc"],
    ["auto_detect", "pricing_engine", "customer_catalog", "ai_optimizer"],
    "Built-in microphone captures voice along with video (over coaxial AoC for HD or IP stream). Enables 'mic' customer filter.",
    {
      maps_to_feature: "mic",
      customer_tooltip_en: "Records spoken conversations and ambient sound clearly with video.",
      customer_tooltip_hi: "वीडियो के साथ-साथ आसपास की आवाज़ और बातचीत भी रिकॉर्ड करता है।",
    }
  ),
  entry(
    "Two-Way Audio",
    "audio",
    ["cctv_camera"],
    ["two-way", "2-way", "two way", "talkback", "speaker"],
    ["auto_detect", "pricing_engine", "customer_catalog", "ai_optimizer"],
    "Includes both mic & speaker so customer can listen and talk through camera via app. Enables '2-way' filter.",
    {
      maps_to_feature: "2-way",
      customer_tooltip_en: "Listen and talk back live through the camera speaker using your mobile app.",
      customer_tooltip_hi: "वॉकी-टॉकी की तरह मोबाइल से बोलकर कैमरे के सामने खड़े व्यक्ति से बात करें।",
    }
  ),
  entry(
    "Siren / Strobe",
    "audio",
    ["cctv_camera"],
    ["siren", "strobe", "active deterrence", "alarm"],
    ["auto_detect", "customer_catalog"],
    "Built-in warning siren and flashing light triggered on night intrusion.",
    { maps_to_feature: "siren" }
  ),

  // ── Storage, Power & Networking ──
  entry(
    "SD Card Slot",
    "storage_power",
    ["cctv_camera"],
    ["sd card", "microsd", "sd slot", "memory card slot"],
    ["auto_detect", "pricing_engine", "installer_bom"],
    "Supports onboard MicroSD card storage; wireless/4G cameras auto-pair with 1x MicroSD card per camera in quotes.",
    {
      maps_to_feature: "sd_slot",
      related_categories: ["storage"],
    }
  ),
  entry(
    "Surveillance Grade",
    "storage_power",
    ["storage"],
    ["surveillance", "skyhawk", "purple", "s300", "24x7"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "Genuine 24x7 continuous-write DVR/NVR hard disk (WD Purple / Seagate SkyHawk / Toshiba S300 class) with 3-yr warranty — earns Green Trust Badge.",
    { related_categories: ["recorder"] }
  ),
  entry(
    "Solar",
    "storage_power",
    ["cctv_camera", "power_device"],
    ["solar", "solar panel", "battery"],
    ["auto_detect", "pricing_engine", "customer_catalog"],
    "Solar panel + rechargeable battery standalone operation for farms and off-grid sites.",
    { maps_to_feature: "solar" }
  ),
  entry(
    "Pure Copper",
    "physical",
    ["cable"],
    ["pure copper", "solid copper", "atc", "oxygen free"],
    ["auto_detect", "customer_catalog", "installer_bom"],
    "100% Solid Pure Copper conductor ensures zero signal drop and minimal voltage loss on long 60–90m runs.",
    { related_categories: ["cctv_camera", "connector"] }
  ),
  entry(
    "H.265+",
    "analytics",
    ["cctv_camera", "recorder"],
    ["h.265+", "h265+", "smart codec", "ultra 265"],
    ["auto_detect", "pricing_engine"],
    "Smart compression reduces daily GB per camera by up to 40–50%, giving longer backup days on the same HDD/SD.",
    { related_categories: ["storage"] }
  ),
  entry(
    "Person / Vehicle AI",
    "analytics",
    ["cctv_camera", "recorder"],
    ["human detection", "person detect", "vehicle detect", "acusense", "smd", "ai motion"],
    ["auto_detect", "customer_catalog"],
    "Filters false leaf/rain alerts and triggers instant mobile notifications only for humans or vehicles.",
    {
      customer_tooltip_en: "Detects real people & vehicles accurately and cuts down false wind/shadow alerts.",
      customer_tooltip_hi: "सिर्फ इंसान या गाड़ी दिखने पर मोबाइल अलर्ट भेजता है — हवा-पत्ते के झूठे अलर्ट रोकता है।",
    }
  ),
];

/**
 * Merges Firestore specification_knowledge records with built-in CCTV defaults.
 * Guarantees legacy docs that only have `{ spec_name, categories }` inherit rich defaults.
 */
export function mergeSpecKnowledge(
  customDocs: Partial<SpecKnowledgeEntry>[] = []
): SpecKnowledgeEntry[] {
  const byId = new Map<string, SpecKnowledgeEntry>();

  for (const base of BUILTIN_SPEC_BRAIN) {
    byId.set(base.id, { ...base });
  }

  for (const raw of customDocs) {
    const specName = String(raw.spec_name || "").trim();
    if (!specName) continue;
    const id = String(raw.id || normalizeSpecDocId(specName));
    const existing = byId.get(id);

    const categories = Array.isArray(raw.categories) && raw.categories.length > 0
      ? Array.from(new Set(raw.categories.map((c) => String(c).trim()).filter(Boolean)))
      : existing?.categories || ["cctv_camera"];

    const aliases = Array.isArray(raw.aliases) && raw.aliases.length > 0
      ? Array.from(new Set(raw.aliases.map((a) => String(a).trim().toLowerCase()).filter(Boolean)))
      : existing?.aliases || [specName.toLowerCase()];

    const whereUsed: SpecUsageScope[] = Array.isArray(raw.where_used) && raw.where_used.length > 0
      ? (raw.where_used as SpecUsageScope[])
      : existing?.where_used || ["auto_detect", "customer_catalog"];

    byId.set(id, {
      id,
      spec_name: specName,
      nature: (raw.nature as SpecNature) || existing?.nature || "other",
      categories,
      aliases,
      maps_to_feature:
        raw.maps_to_feature !== undefined ? String(raw.maps_to_feature) : existing?.maps_to_feature || "",
      where_used: whereUsed,
      product_impact:
        raw.product_impact !== undefined && String(raw.product_impact).trim()
          ? String(raw.product_impact).trim()
          : existing?.product_impact || `Recognizes "${specName}" during catalog classification and spec audits.`,
      related_categories:
        Array.isArray(raw.related_categories) && raw.related_categories.length > 0
          ? raw.related_categories
          : existing?.related_categories || [],
      customer_tooltip_en:
        raw.customer_tooltip_en !== undefined ? raw.customer_tooltip_en : existing?.customer_tooltip_en,
      customer_tooltip_hi:
        raw.customer_tooltip_hi !== undefined ? raw.customer_tooltip_hi : existing?.customer_tooltip_hi,
      is_builtin: existing ? existing.is_builtin && !raw.updated_at : false,
      updated_at: raw.updated_at || existing?.updated_at,
    });
  }

  return Array.from(byId.values());
}

/**
 * Finds the best Knowledge Brain entry for a given badge label (exact or alias match).
 */
export function findSpecEntry(
  specLabel: string,
  knowledge: SpecKnowledgeEntry[]
): SpecKnowledgeEntry | undefined {
  const clean = String(specLabel || "").trim().toLowerCase();
  if (!clean) return undefined;

  const exactId = normalizeSpecDocId(clean);
  const direct = knowledge.find(
    (k) => k.id === exactId || k.spec_name.toLowerCase() === clean
  );
  if (direct) return direct;

  return knowledge.find((k) => k.aliases.some((a) => a.toLowerCase() === clean));
}

/**
 * Groups unselected specs from the Brain for the dropdown picker.
 * Category-relevant specs appear first, followed by other known specs so nothing is hidden.
 */
export function getRemainingSpecsByNature(
  selectedSpecs: string[],
  productCategory: string | undefined,
  knowledge: SpecKnowledgeEntry[]
): {
  recommended: { nature: SpecNature; items: SpecKnowledgeEntry[] }[];
  otherCategoryItems: SpecKnowledgeEntry[];
} {
  const selectedSet = new Set(
    (selectedSpecs || []).map((s) => String(s).trim().toLowerCase())
  );
  const cat = String(productCategory || "").trim().toLowerCase();

  const remaining = knowledge.filter(
    (k) => !selectedSet.has(k.spec_name.toLowerCase())
  );

  const isRelevant = (item: SpecKnowledgeEntry) => {
    if (!cat || cat === "unidentified" || cat === "others") return true;
    return (
      item.categories.includes("all") ||
      item.categories.some((c) => c.toLowerCase() === cat)
    );
  };

  const relevant = remaining.filter(isRelevant);
  const otherCategoryItems = remaining.filter((item) => !isRelevant(item));

  const natureOrder: SpecNature[] = [
    "transmission",
    "imaging",
    "body_placement",
    "audio",
    "storage_power",
    "analytics",
    "physical",
    "other",
  ];

  const grouped = natureOrder
    .map((nature) => ({
      nature,
      items: relevant
        .filter((r) => r.nature === nature)
        .sort((a, b) => a.spec_name.localeCompare(b.spec_name)),
    }))
    .filter((g) => g.items.length > 0);

  return {
    recommended: grouped,
    otherCategoryItems: otherCategoryItems.sort((a, b) =>
      a.spec_name.localeCompare(b.spec_name)
    ),
  };
}

/**
 * Deterministically maps selected specification badges (`technologies`) into:
 * - Canonical `features[]` consumed by `pricing-engine.ts` and `DynamicVariantGenerator.tsx`
 * - Compatible structured product attributes (audio, speaker, wifi, 4g, night_vision_type, poe, form_factor)
 */
export function deriveProductCapabilitiesFromSpecs(
  selectedSpecs: string[],
  knowledge: SpecKnowledgeEntry[],
  existingProduct?: Record<string, any>
): {
  features: string[];
  structuredHints: Record<string, any>;
} {
  const featureSet = new Set<string>(
    Array.isArray(existingProduct?.features)
      ? existingProduct.features.map((f: any) => String(f).trim().toLowerCase()).filter(Boolean)
      : []
  );

  // Known canonical feature keys controlled by specs
  const hints: Record<string, any> = {};

  for (const spec of selectedSpecs || []) {
    const entryMatch = findSpecEntry(spec, knowledge);
    const mapped = entryMatch?.maps_to_feature?.trim().toLowerCase();
    const specLower = spec.trim().toLowerCase();

    if (mapped) {
      featureSet.add(mapped);
    }

    // Specific secondary capabilities & Product Master parity
    if (mapped === "color" || /colorvu|full.?color|dual.?light|starlight/.test(specLower)) {
      featureSet.add("color");
      if (!existingProduct?.night_vision_type || existingProduct.night_vision_type === "ir") {
        hints.night_vision_type = specLower.includes("dual")
          ? "dual_light"
          : specLower.includes("starlight")
          ? "starlight"
          : "color";
      }
    }
    if (mapped === "mic" || specLower === "audio" || specLower.includes("mic")) {
      featureSet.add("audio");
      featureSet.add("mic");
      hints.has_audio = true;
    }
    if (mapped === "2-way" || /two.?way|2.?way|talkback/.test(specLower)) {
      featureSet.add("2-way");
      featureSet.add("speaker");
      featureSet.add("audio");
      featureSet.add("mic");
      hints.has_speaker = true;
      hints.has_audio = true;
    }
    if (mapped === "ptz") {
      featureSet.add("ptz");
      featureSet.add("pt");
      featureSet.add("pan_tilt");
      hints.is_pt = true;
      if (!existingProduct?.form_factor) hints.form_factor = "ptz";
    }
    if (mapped === "pt") {
      featureSet.add("pt");
      featureSet.add("pan_tilt");
      hints.is_pt = true;
    }
    if (mapped === "wifi") {
      featureSet.add("wifi");
      hints.has_wifi = true;
    }
    if (mapped === "4g") {
      featureSet.add("4g");
      featureSet.add("sim");
      hints.has_4g = true;
    }
    if (mapped === "poe") {
      featureSet.add("poe");
      hints.poe = true;
    }
    if (mapped === "sd_slot") {
      featureSet.add("sd_slot");
      hints.has_sd_slot = true;
    }
    if (mapped === "bullet") {
      featureSet.add("bullet");
      featureSet.add("outdoor");
      if (!existingProduct?.form_factor) hints.form_factor = "bullet";
    }
    if (mapped === "dome") {
      featureSet.add("dome");
      if (!existingProduct?.form_factor) hints.form_factor = "dome";
    }
    if (mapped === "outdoor") {
      featureSet.add("outdoor");
    }
    if (mapped === "indoor") {
      featureSet.add("indoor");
    }
    if (mapped === "metal_body") {
      featureSet.add("metal_body");
      hints.is_metal_body = true;
    }
    if (mapped === "varifocal") {
      featureSet.add("varifocal");
      hints.is_varifocal = true;
    }
    if (mapped === "siren") {
      featureSet.add("siren");
      featureSet.add("active_deterrence");
      hints.has_siren = true;
    }
    if (mapped === "solar") {
      featureSet.add("solar");
      hints.is_solar = true;
    }
    if (mapped === "dual_lens") {
      featureSet.add("dual_lens");
      featureSet.add("multi_lens");
      hints.is_dual_lens = true;
    }
    if (specLower === "surveillance grade") {
      hints.is_surveillance_grade = true;
    }
  }

  return {
    features: Array.from(featureSet),
    structuredHints: hints,
  };
}

/**
 * Formats System Brain knowledge entries into structured rules for Rescan / Spec Optimizer.
 */
export function formatSpecKnowledgeForPrompt(
  knowledge: SpecKnowledgeEntry[]
): string {
  return knowledge
    .map((k) => {
      const aliasPart =
        k.aliases.length > 0 ? ` (aliases: ${k.aliases.join(", ")})` : "";
      const impactPart = k.product_impact ? ` — Impact: ${k.product_impact}` : "";
      return `- [${k.nature.toUpperCase()}] Recognize "${k.spec_name}"${aliasPart} for [${k.categories.join(", ")}]${impactPart}`;
    })
    .join("\n");
}

/**
 * Deterministic ₹0 Auto-Suggest helper for Teach New Badge modal.
 * Infers Nature, Customer Filter Mapping, Usage Scopes, Aliases, Product Impact,
 * and colloquial EN/HI customer tooltips from a newly typed specification name.
 */
export function suggestSpecBrainDetails(
  specName: string,
  activeCategory = "cctv_camera"
): {
  nature: SpecNature;
  categories: string[];
  maps_to_feature: string;
  where_used: SpecUsageScope[];
  aliases: string[];
  related_categories: string[];
  product_impact: string;
  customer_tooltip_en: string;
  customer_tooltip_hi: string;
} {
  const clean = specName.trim();
  const lower = clean.toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, "");

  const baseAliases = Array.from(
    new Set([lower, lower.replace(/\s+/g, "-"), compact].filter(Boolean))
  );

  const defaultScopes: SpecUsageScope[] = [
    "auto_detect",
    "pricing_engine",
    "customer_catalog",
    "installer_bom",
  ];

  // 1. Pole / Wall / Corner Mounts & Physical Brackets
  if (/(pole|wall|corner|bracket|mount|junction|waterproof|ip6[5678]|ik10|metal)/i.test(lower)) {
    const isPole = /pole/i.test(lower);
    const isIp = /ip6[5678]|waterproof|weatherproof/i.test(lower);
    return {
      nature: "body_placement",
      categories: [activeCategory || "accessory"],
      maps_to_feature: isIp ? "outdoor" : /metal/i.test(lower) ? "metal_body" : "",
      where_used: defaultScopes,
      aliases: baseAliases,
      related_categories: ["cctv_camera", "accessory"],
      product_impact: isPole
        ? `${clean} enables secure pole/pillar mounting; installer BOM should include heavy-duty pole clamps & weatherproof PVC junction box.`
        : `${clean} defines physical durability and mounting placement in quotation BOM & installer checklist.`,
      customer_tooltip_en: isPole
        ? `${clean}: Ideal for mounting cameras securely on poles, gates, or outdoor pillars.`
        : `${clean}: Rugged outdoor-ready build designed for harsh weather protection.`,
      customer_tooltip_hi: isPole
        ? `${clean}: खंभे (पोल), गेट या बाहर पिलर पर कैमरा मज़बूती से लगाने के लिए उपयुक्त।`
        : `${clean}: धूप, बारिश और धूल से सुरक्षित मज़बूत बॉडी।`,
    };
  }

  // 2. Solar / 4G / Battery / PoE / Transmission
  if (/(solar|4g|sim|lte|poe|wifi|wi-fi|wireless|hybrid|hd|ip)/i.test(lower)) {
    const isSolar = /solar/i.test(lower);
    const is4g = /4g|sim|lte/i.test(lower);
    const isPoe = /poe/i.test(lower);
    return {
      nature: isSolar ? "storage_power" : "transmission",
      categories: [activeCategory || "cctv_camera"],
      maps_to_feature: isSolar ? "solar" : is4g ? "4g" : isPoe ? "poe" : /wifi|wi-fi|wireless/i.test(lower) ? "wifi" : "",
      where_used: defaultScopes,
      aliases: baseAliases,
      related_categories: isPoe ? ["poe_switch", "recorder"] : ["storage", "accessory"],
      product_impact: isSolar
        ? `${clean} runs off-grid on solar + battery; excludes AC SMPS & grid wiring from BOM.`
        : is4g
        ? `${clean} works with 4G SIM cellular data; no Wi-Fi router or DVR/NVR cabling needed.`
        : isPoe
        ? `${clean} transmits power + video over single CAT6 cable via PoE switch/NVR.`
        : `${clean} determines transmission compatibility in quotation topology.`,
      customer_tooltip_en: isSolar
        ? `${clean}: Works without electricity using solar panel & built-in battery.`
        : is4g
        ? `${clean}: Works anywhere with a 4G SIM card — no Wi-Fi broadband needed.`
        : `${clean}: Reliable connectivity & clean single-cable installation.`,
      customer_tooltip_hi: isSolar
        ? `${clean}: बिना बिजली के सोलर पैनल और बैटरी से चलता है।`
        : is4g
        ? `${clean}: बिना Wi-Fi ब्रॉडबैंड के सीधे 4G सिम से चलता है।`
        : `${clean}: भरोसेमंद कनेक्शन और साफ-सुथरी वायरिंग के लिए।`,
    };
  }

  // 3. AI Analytics (ANPR, Face, Line Crossing, Siren, Active Deterrence)
  if (/(anpr|lpr|face|ai|human|vehicle|siren|alarm|deterrence|motion|perimeter)/i.test(lower)) {
    const isSiren = /siren|alarm|deterrence/i.test(lower);
    return {
      nature: "analytics",
      categories: [activeCategory || "cctv_camera"],
      maps_to_feature: isSiren ? "siren" : "",
      where_used: defaultScopes,
      aliases: baseAliases,
      related_categories: ["recorder"],
      product_impact: `${clean} adds smart AI event detection; enables targeted customer recommendations and smart motion recording efficiency.`,
      customer_tooltip_en: `${clean}: Smart detection that alerts you on real activity and reduces false alarms.`,
      customer_tooltip_hi: `${clean}: स्मार्ट AI अलर्ट — असली हरकत पहचानकर तुरंत मोबाइल पर सूचना देता है।`,
    };
  }

  // 4. Audio (Mic, Two-Way, Speaker)
  if (/(mic|audio|two-way|2-way|talk|speaker|intercom)/i.test(lower)) {
    const isTwoWay = /two-way|2-way|talk|speaker|intercom/i.test(lower);
    return {
      nature: "audio",
      categories: [activeCategory || "cctv_camera"],
      maps_to_feature: isTwoWay ? "2-way" : "mic",
      where_used: defaultScopes,
      aliases: baseAliases,
      related_categories: ["recorder"],
      product_impact: `${clean} enables live voice ${isTwoWay ? "communication (mic + speaker)" : "recording (built-in mic)"} in customer catalog filters.`,
      customer_tooltip_en: isTwoWay
        ? `${clean}: Listen and speak live through the camera from your mobile app.`
        : `${clean}: Records clear live audio along with video.`,
      customer_tooltip_hi: isTwoWay
        ? `${clean}: मोबाइल ऐप से कैमरे के ज़रिए सुनें और सामने वाले से बात भी करें।`
        : `${clean}: वीडियो के साथ साफ आवाज़ भी रिकॉर्ड करता है।`,
    };
  }

  // 5. Resolution / Night Vision / Lens
  if (/(mp|4k|uhd|color|night|starlight|darkfighter|wdr|varifocal|dual|lens|ptz)/i.test(lower)) {
    const isColor = /color|starlight|darkfighter/i.test(lower);
    const isDual = /dual/i.test(lower);
    const isPtz = /ptz/i.test(lower);
    const isVarifocal = /varifocal/i.test(lower);
    return {
      nature: isPtz ? "body_placement" : "imaging",
      categories: [activeCategory || "cctv_camera"],
      maps_to_feature: isColor ? "color" : isDual ? "dual_lens" : isPtz ? "ptz" : isVarifocal ? "varifocal" : "",
      where_used: defaultScopes,
      aliases: baseAliases,
      related_categories: ["recorder", "storage"],
      product_impact: `${clean} enhances video clarity / night performance; higher resolutions may require proportional HDD backup sizing.`,
      customer_tooltip_en: isColor
        ? `${clean}: Full-color crystal-clear night vision even in low light.`
        : `${clean}: Sharp, high-detail surveillance clarity for accurate identification.`,
      customer_tooltip_hi: isColor
        ? `${clean}: रात के अंधेरे में भी साफ और रंगीन वीडियो दिखाता है।`
        : `${clean}: चेहरे और नंबर प्लेट साफ पहचानने के लिए बेहतर क्लैरिटी।`,
    };
  }

  // Default fallback for any custom specification
  return {
    nature: "other",
    categories: [activeCategory || "cctv_camera"],
    maps_to_feature: "",
    where_used: defaultScopes,
    aliases: baseAliases,
    related_categories: [],
    product_impact: `${clean} specification tag for accurate product identification, catalog matching, and customer quotation clarity.`,
    customer_tooltip_en: `${clean}: Verified hardware capability included in this setup.`,
    customer_tooltip_hi: `${clean}: इस सेटअप में शामिल सत्यापित हार्डवेयर सुविधा।`,
  };
}
