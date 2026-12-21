import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import {
  getOrSenseCityBoundary,
  listCachedCityBoundaries,
  senseAndPersistUnloadedPincode,
  fetchPincodePolygonFromShards,
  type CityBoundaryRecord,
} from "@/lib/geo/auto-ingest";
import { OFFICIAL_PINCODE_POLYGONS } from "@/lib/geo/officialBoundaries";
import { KNOWN_PINCODE_POLYGONS } from "@/lib/geo/pincodePolygons";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const city = searchParams.get("city")?.trim() || "";
    const state = searchParams.get("state")?.trim() || "";
    const pincode = searchParams.get("pincode")?.replace(/\D/g, "") || "";
    const prefixesParam = searchParams.get("prefixes") || "";
    const prefixes = prefixesParam
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{3}$/.test(s));

    // 1. Resolve City Boundary (checks static bundle -> Firestore geo_boundaries -> auto-senses from Nominatim)
    let cityBoundary: CityBoundaryRecord | null = null;
    if (city) {
      cityBoundary = await getOrSenseCityBoundary(city, state || undefined);
    }

    // 2. Collect auto-sensed PINCODE overrides from Firestore `pincode_cache`
    const sensedPins: Record<
      string,
      { lat: number; lng: number; rings: [number, number][][]; source: string }
    > = {};

    if (pincode.length === 6) {
      // Single PIN lookup (customer map modal or admin isolate) — Official India Post / data.gov.in first
      const officialPoly = OFFICIAL_PINCODE_POLYGONS[pincode];
      const localPoly = officialPoly || KNOWN_PINCODE_POLYGONS[pincode];
      if (localPoly && localPoly.length >= 3) {
        const ring = localPoly.map((p) => [p.lat, p.lng] as [number, number]);
        const lat = ring.reduce((s, p) => s + p[0], 0) / ring.length;
        const lng = ring.reduce((s, p) => s + p[1], 0) / ring.length;
        sensedPins[pincode] = {
          lat: +lat.toFixed(5),
          lng: +lng.toFixed(5),
          rings: [ring],
          source: officialPoly ? "official_static" : "known_static",
        };
      } else {
        const shard = await fetchPincodePolygonFromShards(pincode, req.nextUrl.origin);
        if (shard) {
          sensedPins[pincode] = {
            lat: shard.lat,
            lng: shard.lng,
            rings: shard.rings,
            source: shard.source,
          };
        } else {
          // Check Firestore auto-sensed polygon or sense immediately
          let snap = await adminDb.collection("pincode_cache").doc(pincode).get();
          if (!snap.exists || !snap.data()?.polygon_rings_json) {
            await senseAndPersistUnloadedPincode(pincode, {
              cityHint: city || undefined,
              stateHint: state || undefined,
              originUrl: req.nextUrl.origin,
              triggerSource: "pincode_lookup",
            });
            snap = await adminDb.collection("pincode_cache").doc(pincode).get();
          }
          const d = snap.data();
          if (d?.polygon_rings_json && d.lat && d.lng) {
            try {
              const rings = JSON.parse(d.polygon_rings_json);
              if (Array.isArray(rings) && rings.length > 0) {
                sensedPins[pincode] = {
                  lat: d.lat,
                  lng: d.lng,
                  rings,
                  source: d.polygon_source || "firestore_auto_sensed",
                };
              }
            } catch (_) {}
          }
        }
      }
    } else if (prefixes.length > 0) {
      // Load any Firestore auto-sensed overrides matching requested prefixes
      try {
        const snap = await adminDb
          .collection("pincode_cache")
          .where("auto_sensed", "==", true)
          .get();
        snap.docs.forEach((doc) => {
          const d = doc.data();
          if (!prefixes.includes(doc.id.substring(0, 3))) return;
          if (d.polygon_rings_json && d.lat && d.lng) {
            try {
              const rings = JSON.parse(d.polygon_rings_json);
              if (Array.isArray(rings) && rings.length > 0) {
                sensedPins[doc.id] = {
                  lat: d.lat,
                  lng: d.lng,
                  rings,
                  source: d.polygon_source || "firestore_auto_sensed",
                };
              }
            } catch (_) {}
          }
        });
      } catch (e) {
        console.warn("Failed reading auto-sensed pins:", e);
      }
    }

    const allCities = searchParams.get("listCities") === "1" ? await listCachedCityBoundaries() : undefined;

    return NextResponse.json(
      {
        cityBoundary,
        sensedPins,
        ...(allCities ? { cities: allCities } : {}),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err: any) {
    console.error("GET /api/geo/boundaries error:", err);
    return NextResponse.json({ error: err.message || "Failed to load boundaries" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const pincode = String(body.pincode || "").replace(/\D/g, "");
    const city = String(body.city || "").trim();
    const state = String(body.state || "").trim();

    let cityBoundary: CityBoundaryRecord | null = null;
    if (city) {
      cityBoundary = await getOrSenseCityBoundary(city, state || undefined);
    }
    if (pincode.length === 6) {
      await senseAndPersistUnloadedPincode(pincode, {
        cityHint: city || undefined,
        stateHint: state || undefined,
        originUrl: req.nextUrl.origin,
        triggerSource: "admin_sense",
      });
    }

    return NextResponse.json({ success: true, cityBoundary });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Sense failed" }, { status: 500 });
  }
}
