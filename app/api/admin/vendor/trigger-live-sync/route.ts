/**
 * @file secure-easy/app/(admin)/api/admin/vendor/trigger-live-sync/route.ts
 * @description Dispatches the GitHub Actions Playwright Live Browser Sync workflow
 * (vendor-live-sync.yml) so Manual Sync triggers from the Admin UI fetch real-time
 * MegaCompuWorld prices without Cloudflare bot-challenge failures.
 */

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";

export async function POST() {
  try {
    await requireAdminApi();
  } catch {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  // Rule 15: Scheduled/cloud vendor auto-sync is permanently removed so datacenter or
  // cached runs can never overwrite live catalog pricing.
  return NextResponse.json(
    {
      success: false,
      dispatched: false,
      deprecated: true,
      message:
        "Cloud vendor sync has been permanently disabled per catalog sovereignty rules. Use the Manual Browser Companion inside Catalog Hub → Vendor Price Import (/admin/products?tab=vendor-import).",
    },
    { status: 410 }
  );
}
