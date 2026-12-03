/**
 * @file secure-easy/app/(admin)/api/admin/brands/route.ts
 * @description Admin API for retrieving and registering canonical hardware brands.
 * Deduplicates across built-in canonical brands, Firestore `brands`, and active `products`.
 */

import { NextRequest, NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import {
  getCanonicalBrandKey,
  getCanonicalBrandName,
  getRegisteredCanonicalBrands,
  getUniqueCanonicalBrands,
} from "@/lib/brand-utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdminApi();
    const brandMap = new Map<string, string>();

    const addBrand = (raw?: string | null) => {
      if (!raw) return;
      const key = getCanonicalBrandKey(raw);
      if (!key || key === "all") return;
      if (!brandMap.has(key)) {
        brandMap.set(key, getCanonicalBrandName(raw));
      }
    };

    // 1. Built-in canonical registry
    for (const b of getRegisteredCanonicalBrands()) {
      addBrand(b);
    }

    // 2. Firestore custom registered brands + live products
    if (adminDb) {
      const [brandsSnap, productsSnap] = await Promise.all([
        adminDb.collection("brands").get(),
        adminDb.collection("products").where("is_deleted", "==", false).get(),
      ]);

      brandsSnap.forEach((doc) => {
        const d = doc.data();
        addBrand(d?.name || doc.id);
      });

      const liveProducts = productsSnap.docs.map((d) => d.data() as any);
      for (const b of getUniqueCanonicalBrands(liveProducts)) {
        addBrand(b);
      }
    }

    const brands = Array.from(brandMap.values()).sort((a, b) => a.localeCompare(b));
    return NextResponse.json({ success: true, brands });
  } catch (err: any) {
    const msg = err?.message || "Failed to load brands";
    const status = msg === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAdminApi();
    const body = await req.json();
    const rawName = String(body?.name || "").trim();

    if (!rawName || rawName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Brand name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const key = getCanonicalBrandKey(rawName);
    if (!key || key === "all") {
      return NextResponse.json({ success: false, error: "Invalid brand name." }, { status: 400 });
    }

    const canonicalName = getCanonicalBrandName(rawName);
    const builtInKeys = new Set(getRegisteredCanonicalBrands().map((b) => getCanonicalBrandKey(b)));
    let alreadyExists = builtInKeys.has(key);

    if (adminDb) {
      const docRef = adminDb.collection("brands").doc(key);
      const existing = await docRef.get();
      if (existing.exists) {
        alreadyExists = true;
        const storedName = existing.data()?.name || canonicalName;
        return NextResponse.json({
          success: true,
          brand: storedName,
          alreadyExists: true,
          message: `Mapped to existing registered brand "${storedName}".`,
        });
      }

      await docRef.set({
        name: canonicalName,
        key,
        created_by: session.user?.email || session.uid || "admin",
        created_at: serverTimestamp(),
      });
    }

    return NextResponse.json({
      success: true,
      brand: canonicalName,
      alreadyExists,
      message: alreadyExists
        ? `Mapped to existing registered brand "${canonicalName}".`
        : `Registered new brand "${canonicalName}".`,
    });
  } catch (err: any) {
    const msg = err?.message || "Failed to register brand";
    const status = msg === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
