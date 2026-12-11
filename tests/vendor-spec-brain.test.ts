import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILTIN_SPEC_BRAIN,
  deriveProductCapabilitiesFromSpecs,
  formatSpecKnowledgeForPrompt,
  getRemainingSpecsByNature,
  mergeSpecKnowledge,
  SpecKnowledgeEntry,
} from "../lib/vendor/spec-brain.ts";
import { guessTechnologies } from "../lib/vendor/ai-parser.ts";

test("mergeSpecKnowledge upgrades legacy Firestore docs while adding new taught badges", () => {
  const merged = mergeSpecKnowledge([
    // Legacy doc without nature/aliases/product_impact
    {
      id: "colorvu",
      spec_name: "ColorVu",
      categories: ["cctv_camera", "recorder"],
    },
    // Brand-new custom taught badge
    {
      id: "smart_hybrid_light",
      spec_name: "Smart Hybrid Light",
      nature: "imaging",
      categories: ["cctv_camera"],
      aliases: ["smart hybrid", "hybrid light"],
      maps_to_feature: "color",
      where_used: ["auto_detect", "customer_catalog"],
      product_impact: "Uses IR stealth until human motion triggers warm color LED.",
      updated_at: "2026-12-11T10:00:00Z",
    },
  ]);

  const colorvu = merged.find((e) => e.id === "colorvu");
  assert.ok(colorvu);
  assert.equal(colorvu.nature, "imaging");
  assert.equal(colorvu.maps_to_feature, "color");
  assert.ok(colorvu.categories.includes("recorder"));
  assert.ok(colorvu.product_impact.length > 10);

  const smartHybrid = merged.find((e) => e.id === "smart_hybrid_light");
  assert.ok(smartHybrid);
  assert.equal(smartHybrid.nature, "imaging");
  assert.equal(smartHybrid.maps_to_feature, "color");
  assert.ok(smartHybrid.aliases.includes("smart hybrid"));
});

test("getRemainingSpecsByNature excludes selected badges and prioritizes active category", () => {
  const result = getRemainingSpecsByNature(
    ["HD", "ColorVu"],
    "cctv_camera",
    BUILTIN_SPEC_BRAIN
  );

  const allRecNames = result.recommended.flatMap((g) => g.items.map((i) => i.spec_name));
  assert.equal(allRecNames.includes("HD"), false);
  assert.equal(allRecNames.includes("ColorVu"), false);
  assert.equal(allRecNames.includes("Two-Way Audio"), true);
  assert.equal(allRecNames.includes("Bullet"), true);

  // Storage-only spec like "Surveillance Grade" should go to otherCategoryItems for a camera
  const otherNames = result.otherCategoryItems.map((i) => i.spec_name);
  assert.equal(otherNames.includes("Surveillance Grade"), true);
});

test("guessTechnologies detects newly taught System Brain aliases at zero LLM cost", () => {
  const customBrain: SpecKnowledgeEntry[] = mergeSpecKnowledge([
    {
      spec_name: "DarkFighter",
      nature: "imaging",
      categories: ["cctv_camera"],
      aliases: ["darkfighter", "dark fighter"],
      maps_to_feature: "color",
      where_used: ["auto_detect", "customer_catalog"],
      product_impact: "Ultra-low-light sensor for night color.",
    },
  ]);

  const techs = guessTechnologies(
    "Hikvision 4MP IP Dome Camera Dark Fighter PoE Built-in Mic",
    customBrain,
    "cctv_camera"
  );

  assert.equal(techs.includes("IP"), true);
  assert.equal(techs.includes("Dome"), true);
  assert.equal(techs.includes("PoE"), true);
  assert.equal(techs.includes("Audio"), true);
  assert.equal(techs.includes("DarkFighter"), true);
});

test("deriveProductCapabilitiesFromSpecs maps brand badges to canonical catalog features and hints", () => {
  const customBrain = mergeSpecKnowledge([
    {
      spec_name: "DarkFighter",
      nature: "imaging",
      categories: ["cctv_camera"],
      aliases: ["darkfighter"],
      maps_to_feature: "color",
      where_used: ["auto_detect", "customer_catalog"],
      product_impact: "Low-light color imaging",
    },
  ]);

  const derived = deriveProductCapabilitiesFromSpecs(
    ["HD", "DarkFighter", "Two-Way Audio", "Bullet"],
    customBrain
  );

  assert.equal(derived.features.includes("color"), true);
  assert.equal(derived.features.includes("2-way"), true);
  assert.equal(derived.features.includes("speaker"), true);
  assert.equal(derived.features.includes("mic"), true);
  assert.equal(derived.features.includes("bullet"), true);
  assert.equal(derived.structuredHints.night_vision_type, "color");
  assert.equal(derived.structuredHints.has_speaker, true);
  assert.equal(derived.structuredHints.form_factor, "bullet");
});

test("formatSpecKnowledgeForPrompt outputs nature and product impact cleanly", () => {
  const prompt = formatSpecKnowledgeForPrompt(BUILTIN_SPEC_BRAIN.slice(0, 2));
  assert.match(prompt, /\[TRANSMISSION\]/);
  assert.match(prompt, /Recognize "HD"/);
  assert.match(prompt, /Impact:/);
});
