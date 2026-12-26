import fs from "node:fs";
import path from "node:path";

const shardsDir = path.join(process.cwd(), "public", "data", "pincode-boundaries");
const outPath = path.join(shardsDir, "centroids.json");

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
    rows.push([
      pin,
      Math.round(entry.lat * 10000) / 10000,
      Math.round(entry.lng * 10000) / 10000,
      String(entry.o || "").trim().slice(0, 40),
      String(entry.d || "").trim().slice(0, 32),
      String(entry.c || "").trim().slice(0, 28),
    ]);
  }
}

fs.writeFileSync(outPath, JSON.stringify(rows), "utf8");
console.log(`Generated ${outPath} with ${rows.length} PIN centroids from ${files.length} shards.`);
