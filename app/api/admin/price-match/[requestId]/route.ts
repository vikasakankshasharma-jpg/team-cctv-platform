import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { verifySession } from "@/lib/auth-server";

const ALLOWED_STATUSES = new Set([
  "approved",
  "rejected",
  "counter_offered",
  "under_review",
]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ requestId: string }> }
) {
  const session = await verifySession();
  if (!session.isAuthenticated || session.role !== "super_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { requestId } = await params;
    const body = await request.json();
    const {
      status,
      review_notes,
      approved_discount_flat,
      approved_discount_percent,
      counter_offer_amount,
      lead_id,
    } = body;

    if (!lead_id) {
      return NextResponse.json({ error: "Missing lead_id" }, { status: 400 });
    }
    if (!ALLOWED_STATUSES.has(String(status || ""))) {
      return NextResponse.json({ error: "Invalid review status" }, { status: 400 });
    }

    const leadRef = adminDb.collection("leads").doc(lead_id);
    const requestRef = leadRef.collection("price_match_requests").doc(requestId);

    const [docSnap, leadSnap] = await Promise.all([requestRef.get(), leadRef.get()]);
    if (!docSnap.exists) {
      return NextResponse.json({ error: "Price match request not found" }, { status: 404 });
    }

    const reqData = (docSnap.data() || {}) as Record<string, any>;
    const leadData = (leadSnap.exists ? leadSnap.data() || {} : {}) as Record<string, any>;
    const ourPrice = Number(
      reqData.selected_package_price ?? leadData.total_payable ?? leadData.quoted_amount ?? 0
    );

    let flatDiscount: number | null = null;
    let pctDiscount: number | null = null;
    let finalCounterAmount: number | null = null;

    if (status === "approved" || status === "counter_offered") {
      const hasFlat =
        approved_discount_flat !== undefined &&
        approved_discount_flat !== null &&
        String(approved_discount_flat).trim() !== "";
      const hasPct =
        approved_discount_percent !== undefined &&
        approved_discount_percent !== null &&
        String(approved_discount_percent).trim() !== "";

      if (hasPct) {
        const pct = Number(approved_discount_percent);
        if (!Number.isFinite(pct) || pct < 0 || pct > 60) {
          return NextResponse.json(
            { error: "Discount percentage must be between 0% and 60%." },
            { status: 400 }
          );
        }
        pctDiscount = Math.round(pct * 100) / 100;
        if (ourPrice > 0) {
          flatDiscount = Math.round((ourPrice * pctDiscount) / 100);
          finalCounterAmount = Math.max(0, Math.round(ourPrice - flatDiscount));
        }
      } else if (hasFlat) {
        const flat = Number(approved_discount_flat);
        if (!Number.isFinite(flat) || flat < 0 || (ourPrice > 0 && flat > ourPrice)) {
          return NextResponse.json(
            { error: "Enter a valid flat discount amount within the quote total." },
            { status: 400 }
          );
        }
        flatDiscount = Math.round(flat);
        if (ourPrice > 0) {
          pctDiscount = Math.round((flatDiscount / ourPrice) * 10000) / 100;
          finalCounterAmount = Math.max(0, Math.round(ourPrice - flatDiscount));
        }
      }

      if (
        status === "counter_offered" &&
        finalCounterAmount === null &&
        counter_offer_amount !== undefined &&
        counter_offer_amount !== null &&
        String(counter_offer_amount).trim() !== ""
      ) {
        const amt = Number(counter_offer_amount);
        if (!Number.isFinite(amt) || amt <= 0) {
          return NextResponse.json(
            { error: "Enter a valid counter-offer amount." },
            { status: 400 }
          );
        }
        finalCounterAmount = Math.round(amt);
      }
    }

    await requestRef.update({
      status,
      review_notes: review_notes || null,
      approved_discount_flat: flatDiscount,
      approved_discount_percent: pctDiscount,
      counter_offer_amount: finalCounterAmount,
      reviewer_id: session.user?.uid || "admin",
      reviewer_name: session.user?.name || "Admin",
      reviewer_role: "admin",
      reviewed_at: serverTimestamp(),
    });

    await leadRef.update({
      price_match_status: status,
      updated_at: serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      approved_discount_flat: flatDiscount,
      approved_discount_percent: pctDiscount,
      counter_offer_amount: finalCounterAmount,
    });
  } catch (error: any) {
    console.error("Error updating price match request:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
