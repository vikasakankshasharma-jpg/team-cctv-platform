import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";
import crypto from "crypto";

export async function POST(req: Request) {
  try {
    let session;
    try {
      session = await requireRoleApi(
        ["super_admin", "admin", "operations_manager", "dispatch_coordinator"],
        { strictRevocation: true }
      );
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const quoteId = body.quoteId;
    const staffName = body.staffName;
    const staffPhone = body.staffPhone;
    const staffRole = body.staffRole || body.deliveryMethod || "third_party";
    const deliveryMethod = body.deliveryMethod || (body.staffRole === "internal" ? "internal_staff" : body.staffRole) || "third_party";

    if (!quoteId || !staffName || !staffPhone) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const quoteRef = adminDb.collection("quotes").doc(quoteId);
    const quoteDoc = await quoteRef.get();

    if (!quoteDoc.exists) {
      return NextResponse.json({ error: "Quote not found" }, { status: 404 });
    }

    const quoteData = quoteDoc.data() as any;

    if (quoteData.delivery_status === "DISPATCHED" || quoteData.delivery_status === "DELIVERED") {
      return NextResponse.json({ error: "Already dispatched or delivered" }, { status: 400 });
    }

    // Calculate 90% delivery payment amount
    const totalPayable = quoteData.pricingSnapshot?.total_payable || quoteData.total_payable || 0;
    const paymentAmount = Math.round((totalPayable - 500) * 0.90);

    // Generate cryptographically secure 4-digit OTP and 128-bit delivery_token
    const deliveryOtp = crypto.randomInt(1000, 10000).toString();
    const deliveryToken = crypto.randomBytes(16).toString("hex");
    
    // Generate Razorpay Payment Link
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
    let paymentUrl = "";
    
    try {
      const paymentRes = await fetch(`${baseUrl}/api/payment/razorpay-link`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: paymentAmount,
          customerName: quoteData.customer_name || "Customer",
          customerPhone: quoteData.customer_mobile || "",
          customerEmail: quoteData.customer_email || "customer@example.com",
          description: `Delivery Payment (90%) for Quote ${quoteData.quote_id || quoteId}`,
          quoteId: quoteId,
          notes: {
            payment_type: "delivery_90",
            quoteId: quoteId
          }
        }),
      });
      
      if (paymentRes.ok) {
        const paymentData = await paymentRes.json();
        paymentUrl = paymentData.paymentLink || paymentData.short_url || "";
      } else {
        console.error("Failed to generate payment link:", await paymentRes.text());
      }
    } catch (paymentErr) {
      console.error("Error calling payment link API:", paymentErr);
    }

    
    // ---> NEW INVENTORY ENGINE: DEDUCT STOCK <---
    try {
      const itemsToDeduct = quoteData.hardware_cart || [];
      const hubId = quoteData.hub_id || "hub_delhi_ncr"; // Fallback to main hub

      if (itemsToDeduct.length > 0) {
        const batch = adminDb.batch();
        for (const item of itemsToDeduct) {
          if (!item.sku) continue;
          const stockRef = adminDb.collection("hubs").doc(hubId).collection("stock").doc(item.sku);
          batch.set(stockRef, {
            quantity: require('firebase-admin/firestore').FieldValue.increment(-item.quantity),
            last_updated: new Date().toISOString()
          }, { merge: true });
        }
        await batch.commit();
        console.log("Successfully deducted stock for quote:", quoteId);
      }
    } catch (invErr) {
      console.error("Inventory deduction failed:", invErr);
      // We don't fail the dispatch if inventory fails, but we log it
    }
    // ---> END INVENTORY ENGINE <---

    // Update the quote document
    await quoteRef.update({
      delivery_status: "DISPATCHED",
      delivery_otp: deliveryOtp,
      delivery_token: deliveryToken,
      delivery_method: deliveryMethod,
      dispatched_by: session.uid || session.user?.uid || "unknown",
      assigned_delivery_staff: {
        name: staffName,
        phone: staffPhone,
        role: staffRole // "installer" | "salesperson" | "internal_staff" | "third_party"
      },
      dispatched_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    // Also update the associated Job to status DISPATCHED
    if (quoteData.job_id) {
      try {
        const jobRef = adminDb.collection("jobs").doc(quoteData.job_id);
        await jobRef.update({
          status: "DISPATCHED",
          updated_at: serverTimestamp(),
        });
      } catch (jobErr) {
        console.error("Error updating job status:", jobErr);
      }
    }

    // We can also trigger WhatsApp notifications here
    const { sendCustomerWhatsApp } = await import("@/lib/notification-service");
    const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
    const custLocale = await resolveCustomerLocale({ quoteData, phone: quoteData.customer_mobile });
    const notif = getCustomerNotifications(custLocale);

    // Strict Zero-Cash Authority: never prompt delivery personnel to collect cash
    const customerMessage = notif.deliveryDispatched({
      name: quoteData.customer_name || "",
      amount: Number(paymentAmount || 0).toLocaleString("en-IN"),
      paymentUrl,
      allowCash: false,
    });

    await sendCustomerWhatsApp(quoteData.customer_mobile || "", customerMessage);

    // To Staff (never include customer OTP or cash collection prompts)
    const magicLink = `${baseUrl}/d/${deliveryToken}`;
    const staffMessage = `New Delivery Assigned! Customer: ${quoteData.customer_name} at ${quoteData.address?.full_address || 'Customer site'}. Click here to verify online payment status and enter the customer's handover OTP: ${magicLink}\n\nNote: Zero cash collection authorized. Online payment confirmation is required before handover.`;

    await sendCustomerWhatsApp(staffPhone, staffMessage);

    // Do not expose raw deliveryOtp or secret magic link token in API JSON response
    return NextResponse.json({ success: true, dispatched: true, paymentUrl });
  } catch (error: any) {
    console.error("Delivery dispatch error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
