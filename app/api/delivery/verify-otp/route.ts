import { NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { verifySession } from "@/lib/auth-server";

export async function POST(req: Request) {
  try {
    const { quoteId, otp, token } = await req.json();

    if (!quoteId || !otp) {
      return NextResponse.json({ error: "Missing quoteId or otp" }, { status: 400 });
    }

    const quoteRef = adminDb.collection("quotes").doc(quoteId);
    const quoteDoc = await quoteRef.get();

    if (!quoteDoc.exists) {
      return NextResponse.json({ error: "Quote not found" }, { status: 404 });
    }

    const quoteData = quoteDoc.data() as any;

    // Require either valid delivery magic token OR authenticated internal staff/installer session
    const hasValidToken = Boolean(token && quoteData.delivery_token && token === quoteData.delivery_token);
    if (!hasValidToken) {
      const session = await verifySession();
      const role = String(session.role || "").toLowerCase();
      if (!session.isAuthenticated || role === "customer" || role === "partner") {
        return NextResponse.json({ error: "Unauthorized delivery verification" }, { status: 401 });
      }
    }

    // Rule 9: Strict Zero-Cash Authority — block OTP completion if 90% milestone remains unpaid
    const paymentStatus = String(quoteData.payment_status || "").toLowerCase();
    const isOnlineCleared =
      paymentStatus === "delivery_paid" ||
      paymentStatus === "paid" ||
      paymentStatus === "captured" ||
      quoteData.payment_preference === "online_all";
    if (!isOnlineCleared && quoteData.payment_preference !== "advance_paid_waived") {
      return NextResponse.json(
        { error: "PAYMENT_REQUIRED: 90% milestone balance must be paid online before handover. Zero cash allowed." },
        { status: 402 }
      );
    }

    if (String(quoteData.delivery_otp || "") !== String(otp).trim()) {
      return NextResponse.json({ error: "Invalid OTP" }, { status: 400 });
    }

    if (quoteData.delivery_status === "DELIVERED") {
      return NextResponse.json({ error: "Already delivered" }, { status: 400 });
    }

    // Generate Installer OTPs
    const installStartOtp = Math.floor(1000 + Math.random() * 9000).toString();
    const installEndOtp = Math.floor(1000 + Math.random() * 9000).toString();

    const updatePayload: any = {
      delivery_status: "DELIVERED",
      install_start_otp: installStartOtp,
      install_end_otp: installEndOtp,
      delivered_at: new Date().toISOString(),
      updated_at: serverTimestamp(),
    };

    await quoteRef.update(updatePayload);

    // Update job status if exists
    if (quoteData.job_id) {
      await adminDb.collection("jobs").doc(quoteData.job_id).update({
        status: "DELIVERED",
        delivered_at: new Date().toISOString(),
        updated_at: serverTimestamp(),
      });
    }

    const { sendCustomerWhatsApp } = await import("@/lib/notification-service");
    const { resolveCustomerLocale, getCustomerNotifications } = await import("@/lib/whatsapp/customer-notifications-i18n");
    const custLocale = await resolveCustomerLocale({ quoteData, phone: quoteData.customer_mobile });
    const notif = getCustomerNotifications(custLocale);

    // Notify Customer Handover & provide Start OTP
    await sendCustomerWhatsApp(
      quoteData.customer_mobile || "",
      notif.deliveryConfirmedStartOtp({ otp: String(installStartOtp) })
    );

    // Notify Installer via authenticated field portal route
    if (quoteData.assigned_installer?.phone) {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://cctvquotation.com";
      const jobTarget = quoteData.job_id || quoteId;
      const installerLink = `${baseUrl}/installer/jobs/${encodeURIComponent(jobTarget)}`;
      await sendCustomerWhatsApp(
        quoteData.assigned_installer.phone,
        `Items have been delivered to ${quoteData.customer_name}'s site. You are clear to proceed with installation. Open job: ${installerLink}`
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Delivery verify OTP error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
