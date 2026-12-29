import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { QuoteSnapshot, AppSettings } from '@/types';
import { ensurePdfFontsForLocale, normalizePdfLocale } from '@/lib/pdf/pdf-fonts-indic';
import { resolvePdfImageSrc } from '@/lib/pdf/pdf-image';
import { getPdfLabels, getQuoteValidityNote } from '@/lib/pdf/pdf-i18n';
import {
  calculateGstBreakup,
  cleanPdfItemName,
  formatCleanAddress,
  formatDocNumber,
  formatPdfDate,
  formatPdfINR,
  getIndianStateCode,
  parsePdfDate,
} from '@/lib/pdf/pdf-helpers';
import { SPEECH_LOCALE_MAP } from '@/lib/i18n/mapping';
import { buildTechnicalAdvisories } from '@/lib/quotation/technical-advisories';

// Create styles optimized for professional single-page layout
const styles = StyleSheet.create({
  page: {
    paddingTop: 24,
    paddingBottom: 24,
    paddingHorizontal: 28,
    fontFamily: 'Helvetica',
    fontSize: 8.5,
    color: '#0f172a',
    position: 'relative',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'column',
    maxWidth: '56%',
  },
  headerLogo: {
    width: 140,
    height: 34,
    objectFit: 'contain',
    marginBottom: 4,
  },
  logoText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 2,
    color: '#000000',
    letterSpacing: 0.5,
  },
  companyInfo: {
    fontSize: 7.5,
    color: '#64748b',
    lineHeight: 1.35,
  },
  headerRight: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    maxWidth: '44%',
  },
  quoteTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2563eb', // Indigo / Brand Blue
    marginBottom: 5,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  quoteMetaGrid: {
    flexDirection: 'column',
  },
  quoteMetaRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 2,
  },
  quoteMetaLabel: {
    color: '#64748b',
    fontSize: 7.5,
    marginRight: 8,
    textAlign: 'right',
  },
  quoteMetaValue: {
    fontSize: 7.5,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'right',
  },
  customerBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    padding: 8,
    backgroundColor: '#f8fafc',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  customerInfoCol: {
    width: '49%',
  },
  metaInfoCol: {
    width: '49%',
  },
  preparedForLabel: {
    fontSize: 7,
    fontWeight: 'bold',
    color: '#64748b',
    marginBottom: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  customerName: {
    fontSize: 9.5,
    fontWeight: 'bold',
    marginBottom: 2,
    color: '#0f172a',
  },
  customerPhone: {
    fontSize: 7.5,
    color: '#475569',
  },
  table: {
    width: '100%',
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
  },
  colDesc: { width: '48%', fontWeight: 'bold', paddingRight: 6 },
  colQty: { width: '14%', textAlign: 'center', fontWeight: 'bold', paddingHorizontal: 4 },
  colUnit: { width: '18%', textAlign: 'right', fontWeight: 'bold', paddingHorizontal: 4 },
  colTotal: { width: '20%', textAlign: 'right', fontWeight: 'bold', paddingLeft: 4 },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  itemTitle: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 1,
  },
  itemBrand: {
    fontSize: 6.5,
    color: '#64748b',
  },
  itemText: {
    fontSize: 7.5,
    color: '#334155',
  },
  bottomSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  termsBox: {
    width: '58%',
  },
  termsTitle: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 3,
  },
  termsText: {
    fontSize: 6.5,
    color: '#64748b',
    lineHeight: 1.35,
  },
  totalsBox: {
    width: '38%',
    flexDirection: 'column',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2.5,
  },
  totalLabel: {
    fontSize: 7.5,
    color: '#64748b',
  },
  totalValue: {
    fontSize: 7.5,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 3,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
  },
  grandTotalLabel: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  grandTotalValue: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: '#2563eb',
  },
  watermark: {
    position: 'absolute',
    top: 320,
    left: 28,
    right: 28,
    fontSize: 60,
    fontWeight: 'bold',
    textAlign: 'center',
    transform: 'rotate(-30deg)',
    zIndex: -1,
    opacity: 0.05,
    color: '#2563eb',
  },
  footerMicroText: {
    position: 'absolute',
    bottom: 8,
    left: 28,
    right: 28,
    textAlign: 'center',
    fontSize: 6.5,
    color: '#94a3b8',
  },
});

export const QuotePDFDocument = ({ quote, settings, locale }: { quote: QuoteSnapshot & Record<string, any>; settings?: AppSettings; locale?: string }) => {
  const { 
    id, 
    customer_name, 
    customer_mobile, 
  } = quote;

  const pdfLocale = normalizePdfLocale(locale ?? quote?.preferred_language ?? quote?.language ?? quote?.locale);
  const pdfFont = ensurePdfFontsForLocale(pdfLocale);
  const isEn = pdfLocale === 'en';
  const noUpper = isEn ? {} : { textTransform: 'none' as const, letterSpacing: 0 };
  const L = getPdfLabels(pdfLocale);
  const dateLocale = SPEECH_LOCALE_MAP[pdfLocale] || 'en-IN';

  const companyName = settings?.company_legal_name || settings?.company_name || "TEAM CCTV";
  const tagline = settings?.company_tagline || "Complete Security Systems";
  const gstinDisplay = settings?.company_gstin && settings.company_gstin.trim().length > 0
    ? `${L.gstinPrefix}: ${settings.company_gstin.trim()}`
    : L.gstPending;
  const emailDisplay = settings?.company_email || "sales@teamcctv.com";
  const phoneDisplay = settings?.company_phone ? ` | Ph: ${settings.company_phone}` : "";
  const webDisplay = settings?.company_website || "cctvquotation.com";

  const addressDisplay = formatCleanAddress(
    settings?.company_address_line1,
    settings?.company_address_line2,
    settings?.company_city,
    settings?.company_state ? `${settings.company_state}${settings.company_pincode ? ` - ${settings.company_pincode}` : ''}` : settings?.company_pincode
  );

  const validityDays = Math.max(1, Number(settings?.quote_validity_days || 3));
  const validUntil = quote.validUntil || quote.valid_until || quote.expires_at;
  const createdAt = quote.createdAt || quote.created_at || quote._serverCreatedAt;
  const createdDateObj = parsePdfDate(createdAt) || new Date();
  const effectiveValidUntil = validUntil || new Date(createdDateObj.getTime() + validityDays * 24 * 60 * 60 * 1000);
  const validityNote = getQuoteValidityNote(pdfLocale, validityDays);

  let rawItemsAll: any[] = [];
  if (Array.isArray(quote?.items) && quote.items.length > 0) {
    rawItemsAll = quote.items;
  } else if (Array.isArray(quote?.configurationSnapshot?.items) && quote.configurationSnapshot.items.length > 0) {
    rawItemsAll = quote.configurationSnapshot.items;
  } else if (Array.isArray(quote?.pricingSnapshot?.breakdown?.items) && quote.pricingSnapshot.breakdown.items.length > 0) {
    rawItemsAll = quote.pricingSnapshot.breakdown.items;
  } else if (Array.isArray(quote?.pricingSnapshot?.items) && quote.pricingSnapshot.items.length > 0) {
    rawItemsAll = quote.pricingSnapshot.items;
  } else if (Array.isArray(quote?.pricingSnapshot?.line_items) && quote.pricingSnapshot.line_items.length > 0) {
    rawItemsAll = quote.pricingSnapshot.line_items;
  } else if (Array.isArray(quote?.hardware_cart) && quote.hardware_cart.length > 0) {
    rawItemsAll = quote.hardware_cart;
  } else if (Array.isArray(quote?.configuration_snapshot) && quote.configuration_snapshot.length > 0) {
    rawItemsAll = quote.configuration_snapshot;
  }

  const rawItems = rawItemsAll.filter((it: any) => Number(it?.unit_price ?? it?.unitPrice ?? it?.price ?? 0) >= 0);

  // Check if labor is already included inside rawItems to avoid duplicate rows
  const hasLaborInItems = rawItems.some((item: any) => {
    const pid = (item.product_id || item.id || "").toLowerCase();
    const cat = (item.category || "").toLowerCase();
    const title = (item.display_name || item.name || "").toLowerCase();
    return pid.includes("labor") || pid.includes("install") || cat === "labor" || cat === "installation" || title.includes("installation") || title.includes("labor");
  });

  const addons = Array.isArray(quote?.addons) ? quote.addons : (quote?.pricingSnapshot?.addons || quote?.addons_snapshot || []);
  const laborCost = hasLaborInItems ? 0 : Number(quote?.pricingSnapshot?.labor_cost ?? quote?.labor_cost ?? 0);

  const calculatedItemsTotal =
    rawItems.reduce((acc: number, item: any) => {
      const qty = Number(item.qty || item.quantity || 1);
      const price = Number(item.unit_price || item.unitPrice || item.price || 0);
      return acc + Number(item.line_total || item.lineTotal || (qty * price));
    }, 0) +
    addons.reduce((acc: number, a: any) => acc + Number(a.price || a.unit_price || 0) * Number(a.qty || a.quantity || 1), 0) +
    laborCost;

  const discountAmount = Number(
    quote?.negotiated_discount ||
    quote?.full_payment_discount ||
    quote?.discount_amount ||
    quote?.pricingSnapshot?.discount_amount ||
    0
  );

  const gstRate = Number(quote?.pricingSnapshot?.gst_rate ?? quote?.gst_rate ?? 18);
  const breakup = calculateGstBreakup({
    itemsSubtotalExTax: calculatedItemsTotal || Number(quote?.pricingSnapshot?.gross_subtotal ?? quote?.gross_subtotal ?? 0),
    discountAmount,
    gstPercent: gstRate,
    storedTotalPayable: quote?.pricingSnapshot?.total_payable ?? quote?.total_payable,
    storedNetTaxable: quote?.pricingSnapshot?.net_taxable_amount ?? quote?.net_taxable_amount ?? quote?.pricingSnapshot?.gross_subtotal,
    storedGstAmount: quote?.pricingSnapshot?.gst_amount ?? quote?.gst_amount,
    discountIsPostTax: Number(quote?.full_payment_discount || 0) > 0,
  });

  const pricing = {
    total_payable: breakup.totalPayable,
    items: rawItems,
    addons,
    labor_cost: laborCost,
    gross_subtotal: breakup.grossSubtotal,
    net_taxable: breakup.netTaxable,
    discount_amount: breakup.discountAmount,
    gst_rate: gstRate,
    gst_amount: breakup.gstAmount,
    cgst_amount: breakup.cgstAmount,
    sgst_amount: breakup.sgstAmount,
  };

  const validDate = formatPdfDate(effectiveValidUntil, dateLocale, 'short');
  const createdDate = formatPdfDate(createdDateObj, dateLocale, 'short');
  const quoteRefDisplay = formatDocNumber(quote?.quote_number || id, 'quote', createdDateObj);

  const formatCurrency = (amount: number) => formatPdfINR(amount);

  const sellerGstin = settings?.company_gstin && settings.company_gstin.trim().length > 0 ? settings.company_gstin.trim() : "";
  const sellerState = settings?.company_state || "Rajasthan";
  const sellerStateCode = getIndianStateCode(settings?.company_state_code || sellerState, sellerGstin, "08");
  const buyerGstin = quote?.billing_details?.gstin || quote?.gstin || quote?.gst_number || "";
  const buyerState =
    quote?.billing_details?.state ||
    quote?.requirementSnapshot?.state ||
    quote?.requirementSnapshot?.customer_state ||
    quote?.detected_state ||
    quote?.state ||
    sellerState;
  const explicitBuyerCode = quote?.billing_details?.state_code;
  const mappedBuyerStateCode = getIndianStateCode(buyerState, "", "");
  const buyerStateCode = getIndianStateCode(
    mappedBuyerStateCode && explicitBuyerCode === "08" && mappedBuyerStateCode !== "08"
      ? mappedBuyerStateCode
      : (explicitBuyerCode || buyerState),
    buyerGstin,
    sellerStateCode
  );
  const isInterState = buyerStateCode !== sellerStateCode;

  const pdfAdvisories = buildTechnicalAdvisories({
    items: rawItems,
    technologyPreference: quote?.requirementSnapshot?.technology_preference || quote?.selection?.technology || quote?.technology || null,
    requestedTechnologyPreference: quote?.requirementSnapshot?.requested_technology_preference || quote?.requirementSnapshot?.technology_preference || null,
    broadbandStatus: quote?.requirementSnapshot?.broadband_status || quote?.requirementSnapshot?.q_broadband || null,
    requestedRecordingDays: Number(quote?.requirementSnapshot?.recording_days || quote?.selection?.storage_days || 0) || null,
    powerWiringOption: quote?.requirementSnapshot?.power_wiring_option || null,
    cablingDone: Boolean(quote?.requirementSnapshot?.cabling_done ?? false),
    existingCabling: quote?.requirementSnapshot?.existing_cabling || quote?.requirementSnapshot?.cabling_type || null,
    serviceStatus: quote?.service_status || (quote?.is_reference_quote ? 'waitlist' : null),
    cityLabel: quote?.billing_details?.city || quote?.detected_city || quote?.requirementSnapshot?.customer_city || null,
    pincode: quote?.billing_details?.pincode || quote?.detected_pincode || quote?.requirementSnapshot?.pincode || null,
    totalPayable: pricing.total_payable,
  });

  const resolvedLogo = resolvePdfImageSrc(settings?.pdf_logo_url || settings?.company_logo_url, '/logo-horizontal.jpg');

  return (
    <Document>
      <Page size="A4" style={[styles.page, { fontFamily: pdfFont }]}>
        <Text style={[styles.watermark, noUpper, isEn ? {} : { fontSize: 34 }]}>{L.quotationTitle}</Text>

        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            {resolvedLogo ? (
              <Image src={resolvedLogo} style={styles.headerLogo} />
            ) : (
              <Text style={[styles.logoText, noUpper]}>{companyName}</Text>
            )}
            {tagline ? <Text style={styles.companyInfo}>{tagline}</Text> : null}
            {addressDisplay ? <Text style={styles.companyInfo}>{addressDisplay}</Text> : null}
            <Text style={styles.companyInfo}>{gstinDisplay}</Text>
            <Text style={styles.companyInfo}>{emailDisplay}{phoneDisplay}</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={[styles.quoteTitle, noUpper]}>{L.quotationTitle}</Text>
            <View style={styles.quoteMetaGrid}>
              <View style={styles.quoteMetaRow}>
                <Text style={styles.quoteMetaLabel}>{L.leadRef}:</Text>
                <Text style={styles.quoteMetaValue}>{quoteRefDisplay}</Text>
              </View>
              <View style={styles.quoteMetaRow}>
                <Text style={styles.quoteMetaLabel}>{L.dateIssued}:</Text>
                <Text style={styles.quoteMetaValue}>{createdDate}</Text>
              </View>
              <View style={styles.quoteMetaRow}>
                <Text style={styles.quoteMetaLabel}>{L.validUntil}:</Text>
                <Text style={styles.quoteMetaValue}>{validDate}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Prepared For Box */}
        <View style={styles.customerBox}>
          <View style={styles.customerInfoCol}>
            <Text style={[styles.preparedForLabel, noUpper]}>{L.preparedFor}:</Text>
            <Text style={styles.customerName}>
              {quote?.billing_details?.full_name || quote?.billing_details?.customer_name || customer_name || L.valuedCustomer}
            </Text>
            <Text style={styles.customerPhone}>
              {quote?.billing_details?.phone || quote?.customer_phone || customer_mobile || 'N/A'}
            </Text>
          </View>
          <View style={styles.metaInfoCol}>
            <Text style={[styles.preparedForLabel, noUpper]}>{L.systemSpecs}:</Text>
            <Text style={styles.customerPhone}>{L.scopeAndMaterials}</Text>
            <Text style={styles.customerPhone}>{L.gstInclusiveBadge}</Text>
          </View>
        </View>

        {/* Table */}
        <View style={styles.table}>
          <View style={[styles.tableHeader, isEn ? {} : { fontSize: 7.5 }]}>
            <Text style={styles.colDesc}>{L.itemDescription}</Text>
            <Text style={styles.colQty}>{L.qty}</Text>
            <Text style={styles.colUnit}>{L.unitPrice}</Text>
            <Text style={styles.colTotal}>{L.amount}</Text>
          </View>

          {pricing.items.map((item: any, i: number) => {
            const name = cleanPdfItemName(item.display_name || item.name || item.title || "CCTV Component");
            const qty = item.qty || item.quantity || 1;
            const unitPrice = item.unit_price || item.unitPrice || item.price || 0;
            const lineTotal = item.line_total || item.lineTotal || (qty * unitPrice);
            return (
              <View key={`item-${i}`} style={[styles.tableRow, pricing.items.length > 10 ? { paddingVertical: 2.5 } : {}]} wrap={false}>
                <View style={styles.colDesc}>
                  <Text style={styles.itemTitle}>{name}</Text>
                  {item.brand ? <Text style={styles.itemBrand}>{item.brand}</Text> : null}
                </View>
                <Text style={[styles.colQty, styles.itemText]}>{qty}</Text>
                <Text style={[styles.colUnit, styles.itemText]}>{formatCurrency(unitPrice)}</Text>
                <Text style={[styles.colTotal, styles.itemText]}>{formatCurrency(lineTotal)}</Text>
              </View>
            );
          })}

          {pricing.addons && pricing.addons.map((addon: any, i: number) => {
            const name = addon.display_name || addon.name || "Add-on component";
            const qty = addon.qty || addon.quantity || 1;
            const price = addon.price || addon.unit_price || 0;
            return (
              <View key={`addon-${i}`} style={styles.tableRow} wrap={false}>
                <View style={styles.colDesc}>
                  <Text style={styles.itemTitle}>{name}</Text>
                  <Text style={styles.itemBrand}>Add-on</Text>
                </View>
                <Text style={[styles.colQty, styles.itemText]}>{qty}</Text>
                <Text style={[styles.colUnit, styles.itemText]}>{formatCurrency(price)}</Text>
                <Text style={[styles.colTotal, styles.itemText]}>{formatCurrency(price * qty)}</Text>
              </View>
            );
          })}

          {pricing.labor_cost > 0 && (
            <View style={styles.tableRow} wrap={false}>
              <View style={styles.colDesc}>
                <Text style={styles.itemTitle}>Labor &amp; Installation</Text>
                <Text style={styles.itemBrand}>{L.supportTitle}</Text>
              </View>
              <Text style={[styles.colQty, styles.itemText]}>1</Text>
              <Text style={[styles.colUnit, styles.itemText]}>{formatCurrency(pricing.labor_cost)}</Text>
              <Text style={[styles.colTotal, styles.itemText]}>{formatCurrency(pricing.labor_cost)}</Text>
            </View>
          )}
        </View>

        {/* Technical Advisories & Disclosures Strip */}
        {pdfAdvisories.length > 0 && (
          <View
            style={{
              marginBottom: 8,
              padding: 7,
              backgroundColor: '#fffbeb',
              borderWidth: 1,
              borderColor: '#fcd34d',
              borderRadius: 4,
            }}
            wrap={false}
          >
            <Text style={{ fontSize: 7.5, fontWeight: 'bold', color: '#92400e', marginBottom: 3 }}>
              Important Technical Advisories &amp; Site Notes
            </Text>
            {pdfAdvisories.map((adv) => (
              <Text key={adv.id} style={{ fontSize: 6.5, color: '#451a03', lineHeight: 1.35, marginBottom: 2 }}>
                • {adv.title}: {adv.description}
              </Text>
            ))}
          </View>
        )}

        {/* Bottom Section */}
        <View style={styles.bottomSection} wrap={false}>
          <View style={styles.termsBox}>
            <Text style={styles.termsTitle}>{L.termsTitle}</Text>
            <Text style={styles.termsText}>1. {validityNote}</Text>
            <Text style={styles.termsText}>2. {L.warranty1YrTitle}: {L.warranty1YrBody}</Text>
            <Text style={styles.termsText}>3. {L.supportTitle}: {L.supportBody}</Text>
            <Text style={styles.termsText}>4. {L.advanceTitle}: {L.advanceBody}</Text>
            <Text style={styles.termsText}>5. {L.gstInclusiveBadge}</Text>
            {settings?.bank_account_no && (
              <View style={{ marginTop: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
                <Text style={[styles.termsText, { fontWeight: 'bold', color: '#1e293b' }]}>
                  {L.bankDetailsTitle}: {settings.bank_name || 'Bank'} | A/c: {settings.bank_account_no} | IFSC: {settings.bank_ifsc || ''}
                </Text>
                <Text style={styles.termsText}>
                  A/c Name: {settings.bank_account_name || companyName} {settings.bank_upi_id ? `| UPI: ${settings.bank_upi_id}` : ''}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.totalsBox}>
            {pricing.discount_amount > 0 ? (
              <>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>{L.preDiscountTotal || 'Gross Subtotal (Incl. GST)'}:</Text>
                  <Text style={styles.totalValue}>{formatCurrency(pricing.total_payable + pricing.discount_amount)}</Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: '#16a34a' }]}>{L.discountApplied}:</Text>
                  <Text style={[styles.totalValue, { color: '#16a34a' }]}>-{formatCurrency(pricing.discount_amount)}</Text>
                </View>
              </>
            ) : null}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{L.taxableValue}:</Text>
              <Text style={styles.totalValue}>{formatCurrency(pricing.net_taxable)}</Text>
            </View>
            {isInterState ? (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>{`IGST @ ${pricing.gst_rate}%:`}</Text>
                <Text style={styles.totalValue}>{formatCurrency(pricing.gst_amount)}</Text>
              </View>
            ) : (
              <>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>{`CGST @ ${pricing.gst_rate / 2}%:`}</Text>
                  <Text style={styles.totalValue}>{formatCurrency(pricing.cgst_amount)}</Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>{`SGST @ ${pricing.gst_rate / 2}%:`}</Text>
                  <Text style={styles.totalValue}>{formatCurrency(pricing.sgst_amount)}</Text>
                </View>
              </>
            )}
            
            <View style={styles.grandTotalRow}>
              <Text style={styles.grandTotalLabel}>{L.totalPayable}:</Text>
              <Text style={styles.grandTotalValue}>{formatCurrency(pricing.total_payable)}</Text>
            </View>
          </View>
        </View>

        {/* Micro Footer */}
        <Text style={styles.footerMicroText}>
          {companyName} ({webDisplay}) | Support: {emailDisplay} | {L.gstInclusiveBadge}
        </Text>
      </Page>
    </Document>
  );
};
