import { verifySession } from "@/lib/auth-server";
import { redirect } from "next/navigation";
import { adminDb, adminAuth } from "@/lib/firebase-admin";
import { CustomerDashboardClient, type CustomerQuoteItem } from "@/components/customer/CustomerDashboardClient";
import { RolePwaInstallPrompt } from "@/components/shared/RolePwaInstallPrompt";
import type { Metadata } from "next";
import { getServerLocale, getServerTranslations } from "@/lib/i18n/server-locale";
import { buildPageMetadata } from "@/lib/i18n/seo-metadata";
import { formatAddressSafe } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("customer_dashboard", await getServerLocale());
}

export const dynamic = "force-dynamic";

function sanitizeForClient<T>(obj: T): T {
  if (!obj) return obj;
  try {
    return JSON.parse(
      JSON.stringify(obj, (key, value) => {
        if (value && typeof value === "object") {
          // Firestore Timestamp handling
          if (typeof value.toDate === "function") {
            try {
              return value.toDate().toISOString();
            } catch {
              return null;
            }
          }
          if ("_seconds" in value && typeof value._seconds === "number") {
            return new Date(value._seconds * 1000).toISOString();
          }
        }
        return value;
      })
    );
  } catch (err) {
    console.warn("[CustomerDashboard] Serialization fallback error:", err);
    return {} as T;
  }
}

export default async function CustomerDashboardPage() {
  // Strictly check for a customer session. If an admin logs in here, they get a customer_session.
  const session = await verifySession("customer");

  if (!session.isAuthenticated) {
    // If they don't have a customer session but have another session, redirect them to their rightful portal
    const globalSession = await verifySession();
    if (globalSession.isAuthenticated) {
      const r = globalSession.role as string;
      if (["super_admin", "admin", "sales_staff"].includes(r)) redirect("/admin");
      if (r === "partner") redirect("/partner/dashboard");
      if (r === "installer") redirect("/installer/dashboard");
    }
    redirect("/customer/login?redirect=/customer/dashboard");
  }

  const uid = session.user?.uid || session.uid || "";
  let phoneNumber = session.user?.phone_number;

  // If phone_number is not in session token, fetch from Firebase Auth UserRecord
  if (!phoneNumber && uid) {
    try {
      const userRecord = await adminAuth.getUser(uid);
      phoneNumber = userRecord.phoneNumber;
    } catch (e) {
      console.warn("[CustomerDashboard] Could not fetch user record:", e);
    }
  }

  const rawMobile = phoneNumber ? String(phoneNumber).replace(/\D/g, "").slice(-10) : "";

  const { t } = await getServerTranslations();
  const leadDocsMap = new Map<string, any>();
  const quoteDocsMap = new Map<string, any>();
  const quotesList: CustomerQuoteItem[] = [];
  let customerName = session.user?.name || "";

  try {
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // 1 & 2. FETCH ALL LEADS & DIRECT QUOTES LINKED TO THIS CUSTOMER
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const initialPromises: Promise<void>[] = [];

    if (uid) {
      initialPromises.push(
        adminDb.collection("leads").where("firebase_uid", "==", uid).get()
          .then(snap => snap.docs.forEach(d => leadDocsMap.set(d.id, { id: d.id, ...d.data() })))
          .catch(e => console.warn("[CustomerDashboard] snapByUid error:", e))
      );
      initialPromises.push(
        adminDb.collection("quotes").where("firebase_uid", "==", uid).get()
          .then(snap => snap.docs.forEach(d => quoteDocsMap.set(d.id, { id: d.id, ...d.data() })))
          .catch(() => {}) // Ignored if index not available
      );
    }

    if (rawMobile && rawMobile.length === 10) {
      initialPromises.push(
        adminDb.collection("leads").where("mobile_number", "==", rawMobile).get()
          .then(snap => snap.docs.forEach(d => leadDocsMap.set(d.id, { id: d.id, ...d.data() })))
          .catch(e => console.warn("[CustomerDashboard] snapByMobile error:", e))
      );
      initialPromises.push(
        adminDb.collection("leads").where("customer_phone", "==", rawMobile).get()
          .then(snap => snap.docs.forEach(d => leadDocsMap.set(d.id, { id: d.id, ...d.data() })))
          .catch(e => console.warn("[CustomerDashboard] snapByCustPhone error:", e))
      );
      initialPromises.push(
        adminDb.collection("quotes").where("customer_mobile", "in", [rawMobile, `+91${rawMobile}`]).get()
          .then(snap => snap.docs.forEach(d => quoteDocsMap.set(d.id, { id: d.id, ...d.data() })))
          .catch(() => adminDb.collection("quotes").where("customer_mobile", "==", rawMobile).get()
            .then(snap => snap.docs.forEach(d => quoteDocsMap.set(d.id, { id: d.id, ...d.data() })))
            .catch(e => console.warn("[CustomerDashboard] quotes fallback error:", e))
          )
      );
    }

    await Promise.all(initialPromises);

    const allLeads = Array.from(leadDocsMap.values());
    // Prefer the name they entered in their actual quotations/leads over their auth profile name
    if (allLeads.length > 0) {
      // Find the most recently updated lead/quote with a real name
      const bestName = allLeads.map(l => l.customer_name || l.billing_details?.customer_name || l.name).find(n => n && typeof n === "string" && !n.toLowerCase().includes("admin") && n !== "Valued Client" && n !== "Valued Customer");
      if (bestName) {
        customerName = bestName;
      }
    }
    if ((!customerName || customerName === "Valued Client" || customerName === "Valued Customer") && allLeads.length > 0) {
      customerName = allLeads[0].customer_name || allLeads[0].name || "";
    }
    if (!customerName || customerName === "Valued Client" || customerName === "Valued Customer") {
      customerName = t("dash_valued_client", "Valued Client");
    }

    // Extract quote IDs explicitly attached to leads
    const quoteFetchPromises: Promise<void>[] = [];
    
    for (const lead of allLeads) {
      const candidateIds: string[] = [];
      if (typeof lead.won_quote_id === "string" && lead.won_quote_id.trim()) candidateIds.push(lead.won_quote_id.trim());
      if (typeof lead.latest_quote_id === "string" && lead.latest_quote_id.trim()) candidateIds.push(lead.latest_quote_id.trim());
      if (typeof lead.last_quote_id === "string" && lead.last_quote_id.trim()) candidateIds.push(lead.last_quote_id.trim());

      if (Array.isArray(lead.quote_ids)) {
        candidateIds.push(...lead.quote_ids.filter((id: any) => typeof id === "string" && id.trim()));
      }

      if (Array.isArray(lead.quotes)) {
        lead.quotes.forEach((qItem: any) => {
          if (typeof qItem === "string" && qItem.trim()) candidateIds.push(qItem.trim());
          else if (typeof qItem?.quoteId === "string" && qItem.quoteId.trim()) candidateIds.push(qItem.quoteId.trim());
          else if (typeof qItem?.id === "string" && qItem.id.trim()) candidateIds.push(qItem.id.trim());
        });
      }

      for (const qId of candidateIds) {
        if (!qId || quoteDocsMap.has(qId)) continue;
        quoteDocsMap.set(qId, null); // mark as pending to prevent duplicates in candidate list
        
        quoteFetchPromises.push((async () => {
          try {
            const rootDoc = await adminDb.collection("quotes").doc(qId).get();
            if (rootDoc.exists) {
              quoteDocsMap.set(rootDoc.id, { id: rootDoc.id, lead_id: lead.id, ...rootDoc.data() });
            } else if (lead.id) {
              const subDoc = await adminDb.collection("leads").doc(lead.id).collection("quotes").doc(qId).get();
              if (subDoc.exists) {
                quoteDocsMap.set(subDoc.id, { id: subDoc.id, lead_id: lead.id, ...subDoc.data() });
              } else {
                quoteDocsMap.delete(qId);
              }
            } else {
              quoteDocsMap.delete(qId);
            }
          } catch (err) {
            console.warn(`[CustomerDashboard] Error fetching quote ${qId}:`, err);
            quoteDocsMap.delete(qId);
          }
        })());
      }
    }
    
    await Promise.all(quoteFetchPromises);

    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // 3. CROSS-REFERENCE INVOICES & BUILD FINAL UNIFIED LIST
    // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const invoiceFetchPromises: Promise<void>[] = [];
    const invoicesMap = new Map<string, any>();
    
    for (const [quoteId] of quoteDocsMap.entries()) {
      if (!quoteId) continue;
      invoiceFetchPromises.push((async () => {
        try {
          const invDoc = await adminDb.collection("invoices").doc(quoteId).get();
          if (invDoc.exists) {
            invoicesMap.set(quoteId, invDoc.data());
          }
        } catch (err) {
          console.warn(`[CustomerDashboard] Error fetching invoice ${quoteId}:`, err);
        }
      })());
    }
    await Promise.all(invoiceFetchPromises);

    for (const [quoteId, qData] of quoteDocsMap.entries()) {
      if (!quoteId || !qData) continue;

      const matchingLead =
        allLeads.find((l) => l.id === qData.lead_id || l.id === qData.leadId) ||
        allLeads[0] ||
        {};

      const leadId = qData.lead_id || qData.leadId || matchingLead?.id || quoteId;

      let invData = invoicesMap.get(quoteId) || null;

      const rawTotal = Number(
        qData.pricingSnapshot?.total_payable ??
        qData.total_payable ??
        qData.total ??
        matchingLead?.total_payable ??
        0
      );

      const discountAmount = Number(
        qData.full_payment_discount || 
        qData.discount_amount || 
        (qData.payment_type === "full_discount" || qData.payment_type === "full_discounted" ? Math.round(rawTotal * 0.02) : 0) ||
        0
      );

      const totalPayable = Number(
        invData?.total_amount ??
        qData.total_payable_after_discount ??
        (discountAmount > 0 ? rawTotal - discountAmount : rawTotal)
      );

      const isPaid =
        qData.status === "PAID" ||
        qData.status === "BOOKED" ||
        invData?.status === "PAID" ||
        invData?.status === "BOOKED" ||
        !!qData.paid_at ||
        !!invData?.payment_id ||
        qData.payment_status === "advance_paid" ||
        qData.payment_status === "paid" ||
        (qData.amount_paid || 0) >= 500 ||
        (qData.booking_amount || 0) >= 500 ||
        (matchingLead?.booking_amount || 0) >= 500;

      const amountPaid = Number(
        invData?.amount_paid ??
        qData.amount_paid ??
        (isPaid ? 500 : 0)
      );

      const amountDue = isPaid && (qData.status === "PAID" || invData?.status === "PAID" || qData.payment_type === "full" || qData.payment_type === "full_discount" || qData.payment_type === "full_discounted")
        ? 0
        : Math.max(0, totalPayable - amountPaid);

      let createdStr = new Date().toISOString();
      try {
        if (qData.createdAt) {
          createdStr = typeof qData.createdAt === "string" ? qData.createdAt : qData.createdAt?.toISOString?.() || (typeof qData.createdAt?.toDate === "function" ? qData.createdAt.toDate().toISOString() : createdStr);
        } else if (qData._serverCreatedAt?.toDate) {
          createdStr = qData._serverCreatedAt.toDate().toISOString();
        } else if (invData?.created_at) {
          createdStr = invData.created_at;
        }
      } catch {}

      const cameraCount =
        qData.requirementSnapshot?.camera_count ||
        qData.camera_count ||
        matchingLead?.camera_count ||
        0;

      const propertyType =
        qData.requirementSnapshot?.property_type ||
        qData.property_type ||
        matchingLead?.property_type ||
        `${t("qrc_prop_residential", "Residential")} / ${t("qrc_prop_commercial", "Commercial")}`;

      const siteAddress =
        formatAddressSafe(qData.address) ||
        formatAddressSafe(qData.billing_details?.address_line1) ||
        formatAddressSafe(matchingLead?.address) ||
        matchingLead?.detected_city ||
        t("bo_city_ph", "Jaipur");

      quotesList.push({
        quoteId,
        leadId,
        createdAt: createdStr,
        totalPayable,
        originalTotal: rawTotal,
        discountAmount,
        paymentType: qData.payment_type,
        status: qData.status || invData?.status || "GENERATED",
        cameraCount,
        propertyType,
        siteAddress,
        isPaid,
        customerName: qData.customer_name || qData.billing_details?.customer_name || matchingLead?.customer_name || customerName,
        amountPaid,
        amountDue,
        rawLead: sanitizeForClient(matchingLead),
        rawQuote: sanitizeForClient(qData),
      });
    }

    quotesList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (globalErr) {
    console.error("[CustomerDashboard] Fatal render error caught:", globalErr);
  }

  return (
    <>
      <RolePwaInstallPrompt role="customer" />
      <CustomerDashboardClient
        user={{
          uid: uid || "",
          mobile: rawMobile,
          name: customerName,
        }}
        quotes={sanitizeForClient(quotesList)}
      />
    </>
  );
}
