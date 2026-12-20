import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import {
  mergeSpecKnowledge,
  normalizeSpecDocId,
  SpecKnowledgeEntry,
  SpecNature,
  SpecUsageScope,
} from "@/lib/vendor/spec-brain";

export const dynamic = "force-dynamic";

const VALID_NATURES: SpecNature[] = [
  "transmission",
  "imaging",
  "body_placement",
  "audio",
  "storage_power",
  "analytics",
  "physical",
  "other",
];

const VALID_USAGES: SpecUsageScope[] = [
  "auto_detect",
  "pricing_engine",
  "customer_catalog",
  "installer_bom",
  "ai_optimizer",
];

export async function GET() {
  try {
    await requireAdminApi();
    const snap = await adminDb.collection("specification_knowledge").get();
    const customDocs = snap.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as Record<string, any>),
    }));
    const entries = mergeSpecKnowledge(customDocs);
    return NextResponse.json({
      success: true,
      entries,
      customCount: customDocs.length,
    });
  } catch (error: any) {
    const status = error?.message === "Unauthorized" ? 401 : 500;
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load spec knowledge" },
      { status }
    );
  }
}

export async function POST(request: Request) {
  try {
    await requireAdminApi();
    const body = await request.json();

    const specName = String(body.spec_name || "").trim();
    if (!specName) {
      return NextResponse.json(
        { success: false, error: "Badge / Specification name is required." },
        { status: 400 }
      );
    }

    const docId = normalizeSpecDocId(body.id || specName);
    if (!docId) {
      return NextResponse.json(
        { success: false, error: "Badge name must contain alphanumeric characters." },
        { status: 400 }
      );
    }

    const nature: SpecNature = VALID_NATURES.includes(body.nature)
      ? body.nature
      : "other";

    const categories: string[] = Array.isArray(body.categories)
      ? Array.from(
          new Set(
            body.categories
              .map((c: any) => String(c || "").trim())
              .filter(Boolean)
          )
        )
      : ["cctv_camera"];

    const aliasesInput: string[] = Array.isArray(body.aliases)
      ? body.aliases
      : typeof body.aliases === "string"
      ? body.aliases.split(",")
      : [];

    const aliases = Array.from(
      new Set(
        [specName.toLowerCase(), ...aliasesInput.map((a) => String(a || "").trim().toLowerCase())]
          .filter(Boolean)
      )
    );

    const whereUsed: SpecUsageScope[] = Array.isArray(body.where_used)
      ? body.where_used.filter((u: any): u is SpecUsageScope =>
          VALID_USAGES.includes(u)
        )
      : ["auto_detect", "customer_catalog"];

    const relatedCategories: string[] = Array.isArray(body.related_categories)
      ? Array.from(
          new Set(
            body.related_categories
              .map((c: any) => String(c || "").trim())
              .filter(Boolean)
          )
        )
      : [];

    const entry: Partial<SpecKnowledgeEntry> = {
      id: docId,
      spec_name: specName,
      nature,
      categories: categories.length > 0 ? categories : ["cctv_camera"],
      aliases,
      maps_to_feature: String(body.maps_to_feature || "").trim().toLowerCase(),
      where_used: whereUsed.length > 0 ? whereUsed : ["auto_detect"],
      product_impact: String(body.product_impact || "").trim(),
      related_categories: relatedCategories,
      customer_tooltip_en: String(body.customer_tooltip_en || "").trim() || undefined,
      customer_tooltip_hi: String(body.customer_tooltip_hi || "").trim() || undefined,
      updated_at: new Date().toISOString(),
    };

    if (!entry.product_impact) {
      return NextResponse.json(
        {
          success: false,
          error: "Please describe what this badge means for related products & system topology.",
        },
        { status: 400 }
      );
    }

    // Remove undefined fields before Firestore write
    const firestorePayload = Object.fromEntries(
      Object.entries(entry).filter(([, v]) => v !== undefined)
    );

    await adminDb
      .collection("specification_knowledge")
      .doc(docId)
      .set(firestorePayload, { merge: true });

    const snap = await adminDb.collection("specification_knowledge").get();
    const entries = mergeSpecKnowledge(
      snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Record<string, any>) }))
    );

    return NextResponse.json({
      success: true,
      entry: entries.find((e) => e.id === docId) || entry,
      entries,
    });
  } catch (error: any) {
    const status = error?.message === "Unauthorized" ? 401 : 500;
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to save spec knowledge" },
      { status }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(request.url);
    const id = normalizeSpecDocId(searchParams.get("id") || "");
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing spec id" }, { status: 400 });
    }
    await adminDb.collection("specification_knowledge").doc(id).delete();
    const snap = await adminDb.collection("specification_knowledge").get();
    const entries = mergeSpecKnowledge(
      snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Record<string, any>) }))
    );
    return NextResponse.json({ success: true, entries });
  } catch (error: any) {
    const status = error?.message === "Unauthorized" ? 401 : 500;
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to delete spec knowledge" },
      { status }
    );
  }
}
