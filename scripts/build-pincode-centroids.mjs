import fs from "node:fs";
import path from "node:path";

const shardsDir = path.join(process.cwd(), "public", "data", "pincode-boundaries");
const outPath = path.join(shardsDir, "centroids.json");

const STATE_FIX = {
  Chattisgarh: "Chhattisgarh",
  Chhatisgarh: "Chhattisgarh",
  Jammukashmir: "Jammu & Kashmir",
  Tamilnadu: "Tamil Nadu",
  Orissa: "Odisha",
  Uttaranchal: "Uttarakhand",
  "A - N Islands": "Andaman & Nicobar Islands",
};

const PREFIX_STATE_OVERRIDE = {
  "194": "Ladakh",
  "737": "Sikkim",
  "744": "Andaman & Nicobar Islands",
  "790": "Arunachal Pradesh",
  "791": "Arunachal Pradesh",
  "792": "Arunachal Pradesh",
  "793": "Meghalaya",
  "794": "Meghalaya",
  "795": "Manipur",
  "796": "Mizoram",
  "797": "Nagaland",
  "798": "Nagaland",
  "799": "Tripura",
};

const DISTRICT_FIX = {
  Ananthnag: "Anantnag",
  Ferozpur: "Firozpur",
  "Rae Bareilly": "Rae Bareli",
  Buldana: "Buldhana",
  Yeotmal: "Yavatmal",
  Nawadha: "Nawada",
  Purnea: "Purnia",
  Sibsagar: "Sivasagar",
  Keonjhar: "Kendujhar",
  Palamau: "Palamu",
  AurangabadBihar: "Aurangabad",
  "al Office Katihar": "Katihar",
  "Indore Moffusil": "Indore",
  NARMADAPURAM: "Narmadapuram",
  JAJPUR: "Jajpur",
  "A - N Islands": "South Andaman",
  Sikkim: "Gangtok",
};

const files = fs
  .readdirSync(shardsDir)
  .filter((f) => /^\d{3}\.json$/.test(f))
  .sort();

const rows = [];
for (const file of files) {
  const shard = JSON.parse(fs.readFileSync(path.join(shardsDir, file), "utf8"));
  for (const [pin, entry] of Object.entries(shard)) {
    if (!/^\d{6}$/.test(pin)) continue;
    if (typeof entry.lat !== "number" || typeof entry.lng !== "number") continue;
    const p3 = pin.slice(0, 3);
    const rawState = String(entry.c || "").trim();
    const cleanState = PREFIX_STATE_OVERRIDE[p3] || STATE_FIX[rawState] || rawState;
    const rawDistrict = String(entry.d || "").trim();
    const cleanDistrict = DISTRICT_FIX[rawDistrict] || rawDistrict;
    rows.push([
      pin,
      Math.round(entry.lat * 10000) / 10000,
      Math.round(entry.lng * 10000) / 10000,
      String(entry.o || "").trim().slice(0, 40),
      cleanDistrict.slice(0, 32),
      cleanState.slice(0, 28),
    ]);
  }
}

fs.writeFileSync(outPath, JSON.stringify(rows), "utf8");
const states = new Set(rows.map((r) => r[5]));
console.log(`Generated ${outPath} with ${rows.length} PIN centroids across ${states.size} normalized states/UTs from ${files.length} shards.`);
