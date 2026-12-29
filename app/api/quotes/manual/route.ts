import { NextRequest, NextResponse } from "next/server";
import { adminDb, serverTimestamp } from "@/lib/firebase-admin";
import { requireAdminApi } from "@/lib/auth-server";
import { reverseInclusiveGst, normalizeGstPercent, roundCurrency } from "@/lib/gst-utils";
import { getCachedAdminSettings } from "@/lib/cached-settings";


export async function POST(req: NextRequest) {
  try {
    await requireAdminApi();
    const body = await req.json();
    const { 
      lead_id, items, addons, discount_percent, discount_amount, 
      subtotal, total_payable, installation_cost, note,
      total_purchase_cost, gross_profit_value, gross_profit_percent 
    } = body;

    if (!items || items.length === 0) {
      return NextResponse.json({ success: false, message: "Missing items" }, { status: 400 });
    }

    // Generate Quote ID
    const year = new Date().getFullYear();
    const randomSuffix = Math.floor(10000 + Math.random() * 90000);
    const quoteId = `QT-${year}-${randomSuffix}-M`; // -M for manual

    let customer_name = "Manual Walk-in";
    let customer_mobile = "0000000000";
    let customerId = `CUST-${year}-${Math.floor(10000 + Math.random() * 90000)}`;

    if (lead_id) {
        const leadDoc = await adminDb.collection("leads").doc(lead_id).get();
        if (leadDoc.exists) {
            const data = leadDoc.data();
            customer_name = data?.customer_name || customer_name;
            customer_mobile = data?.mobile_number || customer_mobile;
            
            if (data?.customerId) {
                customerId = data.customerId;
            } else if (data?.firebase_uid) {
                const custDocs = await adminDb.collection("customers").where("authUid", "==", data.firebase_uid).limit(1).get();
                if (!custDocs.empty) {
                    customerId = custDocs.docs[0].id;
                } else {
                    await adminDb.collection("customers").doc(customerId).set({
                        id: customerId,
                        authUid: data.firebase_uid,
                        name: customer_name,
                        phone: customer_mobile,
                        type: "ONLINE_PORTAL",
                        createdAt: new Date().toISOString()
                    });
                }
            } else {
                await adminDb.collection("customers").doc(customerId).set({
                    id: customerId,
                    authUid: null,
                    name: customer_name,
                    phone: customer_mobile,
                    type: "WALK_IN",
                    createdAt: new Date().toISOString()
                });
            }
        }
    } else {
         await adminDb.collection("customers").doc(customerId).set({
             id: customerId,
             authUid: null,
             name: customer_name,
             phone: customer_mobile,
             type: "WALK_IN",
             createdAt: new Date().toISOString()
         });
    }

    // Server-side sanitization & 18% GST-Paid reverse reconciliation (never trust client gst_rate=0 or NaN math)
    const settings = await getCachedAdminSettings();
    const gstRatePct = normalizeGstPercent(settings?.gst_rate, 18);

    const sanitizedItems = (Array.isArray(items) ? items : []).map((it: any) => {
      const qty = Math.max(1, Math.min(5000, Math.floor(Number(it?.qty ?? it?.quantity ?? 1) || 1)));
      const unitPrice = Number(it?.unit_price ?? it?.unitPrice ?? it?.price ?? 0);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new Error("INVALID_MANUAL_ITEM_PRICE");
      }
      const lineTotal = roundCurrency(qty * unitPrice);
      return {
        ...it,
        qty,
        unit_price: roundCurrency(unitPrice),
        line_total: lineTotal,
      };
    });

    const sanitizedAddons = (Array.isArray(addons) ? addons : []).map((ad: any) => {
      const qty = Math.max(1, Math.min(500, Math.floor(Number(ad?.qty ?? ad?.quantity ?? 1) || 1)));
      const unitPrice = Number(ad?.price ?? ad?.unit_price ?? 0);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new Error("INVALID_MANUAL_ITEM_PRICE");
      }
      return {
        ...ad,
        qty,
        price: roundCurrency(unitPrice),
        line_total: roundCurrency(qty * unitPrice),
      };
    });

    const itemsSubtotal = roundCurrency(sanitizedItems.reduce((s: number, it: any) => s + it.line_total, 0));
    const addonsTotal = roundCurrency(sanitizedAddons.reduce((s: number, ad: any) => s + ad.line_total, 0));
    const safeInstallCost = Math.max(0, Number.isFinite(Number(installation_cost)) ? Number(installation_cost) : 0);
    const grossSubtotal = roundCurrency(itemsSubtotal + addonsTotal + safeInstallCost);

    const safeDiscPct = Math.max(0, Math.min(100, Number.isFinite(Number(discount_percent)) ? Number(discount_percent) : 0));
    const rawDiscAmt = Number.isFinite(Number(discount_amount)) && Number(discount_amount) > 0
      ? Number(discount_amount)
      : Math.round(grossSubtotal * (safeDiscPct / 100));
    const safeDiscount = Math.min(grossSubtotal, Math.max(0, roundCurrency(rawDiscAmt)));
    const payableAfterDiscount = Math.max(0, roundCurrency(grossSubtotal - safeDiscount));

    const {
      gstRate,
      taxableAmount: netTaxableAmount,
      gstAmount,
      grossAmount: serverTotalPayable,
    } = reverseInclusiveGst(payableAfterDiscount, gstRatePct);

    const safePurchaseCost = Math.max(0, Number.isFinite(Number(total_purchase_cost)) ? roundCurrency(Number(total_purchase_cost)) : 0);
    const serverProfitValue = safePurchaseCost > 0
      ? roundCurrency(serverTotalPayable - safePurchaseCost)
      : (Number.isFinite(Number(gross_profit_value)) ? roundCurrency(Number(gross_profit_value)) : 0);
    const serverProfitPercent = serverTotalPayable > 0 && safePurchaseCost > 0
      ? Number(((serverProfitValue / serverTotalPayable) * 100).toFixed(2))
      : (Number.isFinite(Number(gross_profit_percent)) ? Number(gross_profit_percent) : 0);
    const marginWarnings: string[] = [];
    if (safePurchaseCost > 0 && serverProfitValue < 0) {
      marginWarnings.push(`CRITICAL LOSS ALERT: Manual quote is ₹${Math.abs(serverProfitValue).toLocaleString("en-IN")} BELOW cost.`);
    } else if (safePurchaseCost > 0 && settings?.minimum_margin_threshold && serverProfitPercent < settings.minimum_margin_threshold) {
      marginWarnings.push(`Low Margin Alert: ${serverProfitPercent}% (Threshold: ${settings.minimum_margin_threshold}%)`);
    }

    const pricingSnapshot = {
      plan_type: "custom",
      technology: "custom",
      items: sanitizedItems,
      addons: sanitizedAddons,
      base_hardware_cost: itemsSubtotal,
      cabling_cost: 0,
      labor_cost: safeInstallCost,
      addons_total: addonsTotal,
      gross_subtotal: grossSubtotal,
      referral_discount: safeDiscount,
      net_taxable_amount: netTaxableAmount,
      gst_rate: gstRate,
      gst_amount: gstAmount,
      total_payable: serverTotalPayable,
      total_purchase_cost: safePurchaseCost,
      gross_profit_value: serverProfitValue,
      gross_profit_percent: serverProfitPercent,
      margin_warnings: marginWarnings,
    };

    const validUntilDate = new Date();
    validUntilDate.setDate(validUntilDate.getDate() + 7);

    const snapshot: any = {
      id: quoteId,
      lead_id: lead_id || null,
      leadId: lead_id || null,
      customerId,
      customer_mobile,
      customer_name,
      items: sanitizedItems,
      total_payable: serverTotalPayable,
      requirementSnapshot: { manual: true, camera_count: sanitizedItems.reduce((acc: number, curr: any) => String(curr.display_name || curr.name || "").toLowerCase().includes("camera") ? acc + curr.qty : acc, 0) },
      configurationSnapshot: { selected_items: sanitizedItems, items: sanitizedItems },
      pricingSnapshot,
      selectedPlan: "custom" as any,
      source: "manual",
      status: "GENERATED",
      leadStatus: "NEW",
      version: 1,
      salesNotes: note,
      createdAt: new Date().toISOString(),
      validUntil: validUntilDate.toISOString()
    };

    // Save to unified 'quotes' collection
    await adminDb.collection("quotes").doc(quoteId).set({
        ...snapshot,
        _serverCreatedAt: serverTimestamp(),
    });

    // Optional: Keep legacy leads update for backward compatibility
    if (lead_id) {
        await adminDb.collection("leads").doc(lead_id).update({
            status: "quoted",
            last_quote_id: quoteId
        });
    }

    return NextResponse.json({ id: quoteId, message: "Manual Quote generated successfully" }, { status: 201 });
  } catch (err: any) {
    if (err?.message === "INVALID_MANUAL_ITEM_PRICE") {
      return NextResponse.json({ success: false, message: "Invalid item price in manual quote (must be a non-negative number)." }, { status: 400 });
    }
    if (err?.message === "Unauthorized") {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    console.error("[Manual Quote Error]", err);
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}



