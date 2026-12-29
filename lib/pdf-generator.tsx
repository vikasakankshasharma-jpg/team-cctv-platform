import React from 'react';
import { Page, Text, View, Document, StyleSheet } from '@react-pdf/renderer';
import type { PricingResult, Lead, AppSettings } from '@/types';
import { ensurePdfFontsForLocale, normalizePdfLocale } from '@/lib/pdf/pdf-fonts-indic';
import { formatHardwarePackageTitle, getPdfLabels, getQuoteValidityNote } from '@/lib/pdf/pdf-i18n';
import { SPEECH_LOCALE_MAP } from '@/lib/i18n/mapping';

const styles = StyleSheet.create({
  page: {
    padding: 30,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
  },
  // Header section with Blue accent
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottom: '2px solid #2563eb',
    paddingBottom: 16,
    marginBottom: 16,
  },
  brandName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1e3a8a', // Deep Blue
    letterSpacing: 1,
  },
  brandSlogan: {
    fontSize: 9,
    color: '#64748b',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  headerMeta: {
    textAlign: 'right',
  },
  quoteTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 2,
  },
  quoteSub: {
    fontSize: 9,
    color: '#64748b',
  },

  // Customer & Info Grid
  infoGrid: {
    flexDirection: 'row',
    marginBottom: 20,
    gap: 20,
  },
  infoCol: {
    flex: 1,
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    border: '1px solid #f1f5f9',
  },
  infoLabel: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  infoValue: {
    fontSize: 11,
    color: '#1e293b',
    fontWeight: 'bold',
  },

  // Table
  sectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#334155',
    marginBottom: 8,
    paddingLeft: 4,
    borderLeft: '4px solid #3b82f6',
  },
  table: {
    width: '100%',
    marginBottom: 20,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    padding: 8,
    borderRadius: 4,
    marginBottom: 4,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottom: '1px solid #f1f5f9',
    padding: 10,
    alignItems: 'center',
  },
  colDesc: { flex: 4, fontSize: 10, color: '#334155' },
  colQty: { flex: 1, fontSize: 10, color: '#475569', textAlign: 'center' },
  colRate: { flex: 1.5, fontSize: 10, color: '#475569', textAlign: 'right' },
  colTotal: { flex: 1.5, fontSize: 10, color: '#0f172a', fontWeight: 'bold', textAlign: 'right' },
  headerCol: { fontWeight: 'bold', color: '#64748b', fontSize: 9, textTransform: 'uppercase' },

  // Summary Card
  summaryContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
  },
  summaryCard: {
    width: '45%',
    padding: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    border: '1px solid #e2e8f0',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summLabel: { fontSize: 10, color: '#64748b' },
  summVal: { fontSize: 10, color: '#334155', fontWeight: 'bold' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTop: '2px solid #e2e8f0',
  },
  totalLabel: { fontSize: 14, fontWeight: 'bold', color: '#0f172a' },
  totalVal: { fontSize: 16, fontWeight: 'bold', color: '#2563eb' },

  // Professional Sections
  professionalBlock: {
    marginTop: 20,
    padding: 12,
    backgroundColor: '#fffdfa',
    border: '1px solid #fed7aa',
    borderRadius: 8,
  },
  blockTitle: { fontSize: 10, fontWeight: 'bold', color: '#9a3412', marginBottom: 6 },
  blockText: { fontSize: 9, color: '#7c2d12', lineHeight: 1.4 },

  footer: {
    position: 'absolute',
    bottom: 15,
    left: 30,
    right: 30,
    paddingTop: 8,
    borderTop: '1px solid #e2e8f0',
    textAlign: 'center',
  },
  footerText: {
    fontSize: 8,
    color: '#94a3b8',
    marginBottom: 2,
  }
});

interface QuotePDFProps {
  quote: PricingResult;
  lead: Lead;
  settings: AppSettings;
  quoteId: string;
  sharedToNumber?: string;  // Secondary recipient number for WhatsApp share
  locale?: string;
}

export function QuotePDFDocument({ quote, lead, settings, quoteId, sharedToNumber, locale }: QuotePDFProps) {
  const pdfLocale = normalizePdfLocale(locale || (lead as any)?.preferred_language || (quote as any)?.preferred_language);
  const pdfFont = ensurePdfFontsForLocale(pdfLocale);
  const L = getPdfLabels(pdfLocale);
  const dateStr = new Date().toLocaleDateString(SPEECH_LOCALE_MAP[pdfLocale] || 'en-IN', {
    day: '2-digit', month: 'long', year: 'numeric'
  });
  const hardwareTitle = formatHardwarePackageTitle({
    ...quote,
    ...((quote as any)?.requirement || {}),
  });

  return (
    <Document title={`TEAM_CCTV_Quote_${quoteId}`}>
      <Page size="A4" style={[styles.page, { fontFamily: pdfFont }]}>
        
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.brandName, pdfLocale !== 'en' ? { letterSpacing: 0 } : {}]}>{settings.company_name}</Text>
            <Text style={[styles.brandSlogan, pdfLocale !== 'en' ? { letterSpacing: 0, textTransform: 'none' } : {}]}>Professional Security Infrastructure</Text>
          </View>
          <View style={styles.headerMeta}>
            <Text style={styles.quoteTitle}>{L.quotationTitle}</Text>
            <Text style={styles.quoteSub}>#{quoteId.toUpperCase().slice(0, 8)}</Text>
            <Text style={[styles.quoteSub, { marginTop: 4 }]}>{L.dateIssued}: {dateStr}</Text>
          </View>
        </View>

        {/* Customer & Project Info */}
        <View style={styles.infoGrid}>
          <View style={styles.infoCol}>
            <Text style={[styles.infoLabel, pdfLocale !== 'en' ? { textTransform: 'none' } : {}]}>{L.preparedFor}</Text>
            <Text style={styles.infoValue}>{lead.customer_name}</Text>
            <Text style={{ fontSize: 9, color: '#64748b', marginTop: 4 }}>+91 {lead.mobile_number}</Text>
            {lead.address && (
              <View style={{ marginTop: 6, borderTop: '1px solid #e2e8f0', paddingTop: 6 }}>
                <Text style={{ fontSize: 8, color: '#475569', fontWeight: 'bold' }}>{L.installationSite}:</Text>
                <Text style={{ fontSize: 8, color: '#64748b' }}>{lead.address.pincode}, {lead.address.full_address}</Text>
                <Text style={{ fontSize: 7, color: '#888' }}>Landmark: {lead.address.landmark1}</Text>
                <Text style={{ fontSize: 7, color: '#94a3b8' }}>{lead.address.landmark2}</Text>
                <Text style={{ fontSize: 7, color: '#cbd5e1', marginTop: 2 }}>GPS: {lead.address.coordinates?.lat?.toFixed(4)}, {lead.address.coordinates?.lng?.toFixed(4)}</Text>
              </View>
            )}
            {!lead.address && <Text style={{ fontSize: 9, color: '#64748b' }}>{(lead?.property_type || 'Property').toUpperCase()} Setup</Text>}
          </View>
          <View style={styles.infoCol}>
            <Text style={[styles.infoLabel, pdfLocale !== 'en' ? { textTransform: 'none' } : {}]}>{L.systemSpecs}</Text>
            <Text style={styles.infoValue}>{quote.technology || 'Standard HD'} Surveillance</Text>
            <Text style={{ fontSize: 9, color: '#64748b', marginTop: 4 }}>{hardwareTitle}</Text>
            <Text style={{ fontSize: 9, color: '#64748b' }}>Site: {(lead?.property_type || 'Property').toUpperCase()}</Text>
          </View>
        </View>

        {/* Main Hardware Table */}
        <Text style={styles.sectionTitle}>{L.scopeAndMaterials}</Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.colDesc, styles.headerCol]}>{L.itemDescription}</Text>
            <Text style={[styles.colQty, styles.headerCol]}>{L.qty}</Text>
            <Text style={[styles.colRate, styles.headerCol]}>{L.unitPrice}</Text>
            <Text style={[styles.colTotal, styles.headerCol]}>{L.amount}</Text>
          </View>
          
          {(quote.items || []).map((item: any, i: number) => {
            const qty = Number(item.qty ?? item.quantity ?? 1);
            const unitPrice = Number(item.unit_price ?? item.unitPrice ?? 0);
            const lineTotal = Number(item.line_total ?? qty * unitPrice);
            const itemName = String(item.display_name || item.name || 'CCTV Hardware')
              .replace(/\s*\(\s*-?\s*(?:outdoor|indoor)\s*\)/gi, '')
              .replace(/\s{2,}/g, ' ')
              .trim();
            return (
              <View key={i} style={styles.tableRow}>
                <Text style={styles.colDesc}>{itemName}</Text>
                <Text style={styles.colQty}>{qty}</Text>
                <Text style={styles.colRate}>₹{unitPrice.toLocaleString('en-IN')}</Text>
                <Text style={styles.colTotal}>₹{lineTotal.toLocaleString('en-IN')}</Text>
              </View>
            );
          })}

          {/* Add-ons in same table for cleaner look */}
          {(quote.addons || []).map((addon: any, i: number) => (
            <View key={`addon-${i}`} style={[styles.tableRow, { backgroundColor: '#fcfcfc' }]}>
              <Text style={[styles.colDesc, { color: '#2563eb', fontWeight: 'bold' }]}>
                Add-on: {addon.display_name}
              </Text>
              <Text style={styles.colQty}>{addon.qty || 1}</Text>
              <Text style={styles.colRate}>₹{Math.round(Number(addon.price || 0) / (addon.qty || 1)).toLocaleString('en-IN')}</Text>
              <Text style={styles.colTotal}>₹{Number(addon.price || 0).toLocaleString('en-IN')}</Text>
            </View>
          ))}
        </View>

        {/* Financial Summary Box */}
        {(() => {
          const pdfGstPct = quote.gst_rate && quote.gst_rate <= 1 ? Math.round(quote.gst_rate * 100) : Number(quote.gst_rate ?? 18);
          const pdfDiscount = Number(quote.referral_discount || 0);
          const pdfTotal = Number(quote.total_payable ?? (quote as any).pricingSnapshot?.total_payable ?? 0);
          const pdfTaxable = Math.round((pdfTotal / (1 + pdfGstPct / 100)) * 100) / 100;
          const pdfGst = Math.round((pdfTotal - pdfTaxable) * 100) / 100;
          const pdfCgst = Math.round((pdfGst / 2) * 100) / 100;
          const pdfSgst = Math.round((pdfGst - pdfCgst) * 100) / 100;
          const billingState = String((quote as any).billing_details?.state_code || (quote as any).state_code || "08").slice(0, 2);
          const isInter = Boolean(billingState && billingState !== "08");

          return (
            <View style={styles.summaryContainer} wrap={false}>
              <View style={styles.summaryCard}>
                {pdfDiscount > 0 && (
                  <>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summLabel}>{L.preDiscountTotal}</Text>
                      <Text style={styles.summVal}>₹{(pdfTotal + pdfDiscount).toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <Text style={[styles.summLabel, { color: '#16a34a' }]}>{L.discountApplied}</Text>
                      <Text style={[styles.summVal, { color: '#16a34a' }]}>-₹{pdfDiscount.toLocaleString('en-IN')}</Text>
                    </View>
                  </>
                )}
                <View style={styles.summaryRow}>
                  <Text style={styles.summLabel}>{L.taxableValue}</Text>
                  <Text style={styles.summVal}>₹{pdfTaxable.toLocaleString('en-IN')}</Text>
                </View>
                {isInter ? (
                  <View style={[styles.summaryRow, { marginTop: 6, paddingTop: 6, borderTop: '1px solid #e2e8f0' }]}>
                    <Text style={styles.summLabel}>{`IGST @ ${pdfGstPct}%`}</Text>
                    <Text style={styles.summVal}>₹{pdfGst.toLocaleString('en-IN')}</Text>
                  </View>
                ) : (
                  <>
                    <View style={[styles.summaryRow, { marginTop: 6, paddingTop: 6, borderTop: '1px solid #e2e8f0' }]}>
                      <Text style={styles.summLabel}>{`CGST @ ${pdfGstPct / 2}%`}</Text>
                      <Text style={styles.summVal}>₹{pdfCgst.toLocaleString('en-IN')}</Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summLabel}>{`SGST @ ${pdfGstPct / 2}%`}</Text>
                      <Text style={styles.summVal}>₹{pdfSgst.toLocaleString('en-IN')}</Text>
                    </View>
                  </>
                )}
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>{L.totalPayable}</Text>
                  <Text style={styles.totalVal}>₹{pdfTotal.toLocaleString('en-IN')}</Text>
                </View>
                <Text style={{ fontSize: 7.5, color: '#16a34a', textAlign: 'right', marginTop: 4 }}>{L.gstInclusiveBadge}</Text>
              </View>
            </View>
          );
        })()}

        {/* Professional T&C and Bank Details */}
        <View style={styles.infoGrid} wrap={false}>
          <View style={[styles.infoCol, { backgroundColor: '#fff' }]}>
            <Text style={[styles.infoLabel, pdfLocale !== 'en' ? { textTransform: 'none' } : {}]}>{L.termsTitle}</Text>
            <Text style={[styles.blockText, { fontSize: 8 }]}>
              1. {L.advanceTitle}: {L.advanceBody}{"\n"}
              2. {L.deliveryPayment90} at material delivery before installation starts.{"\n"}
              3. {L.finalPayment10} after final testing &amp; site handover.{"\n"}
              4. {L.warranty1YrTitle}: {L.warranty1YrBody}{"\n"}
              5. {getQuoteValidityNote(pdfLocale, settings.quote_validity_days || 3)}
            </Text>
          </View>
          <View style={[styles.infoCol, { backgroundColor: '#fff' }]}>
            <Text style={[styles.infoLabel, pdfLocale !== 'en' ? { textTransform: 'none' } : {}]}>{L.bankDetailsTitle}</Text>
            <Text style={[styles.blockText, { fontSize: 8 }]}>
              A/c Name: {settings.bank_account_name || settings.company_legal_name || settings.company_name || "TEAM CCTV SOLUTIONS"}{"\n"}
              A/c No: {settings.bank_account_no || "Pending"} ({settings.bank_name || "Bank"}){"\n"}
              IFSC: {settings.bank_ifsc || "Pending"}{"\n"}
              {settings.bank_upi_id ? `UPI ID: ${settings.bank_upi_id}` : ""}
            </Text>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          {sharedToNumber && (
            <View style={{ marginBottom: 8, paddingBottom: 8, borderBottom: '1px solid #e2e8f0' }}>
              <Text style={[styles.footerText, { color: '#2563eb', fontWeight: 'bold', fontSize: 9 }]}>
                This quote was also shared with: +91 {sharedToNumber}
              </Text>
            </View>
          )}
          <Text style={styles.footerText}>Thank you for choosing {settings.company_name} for your security needs.</Text>
          <Text style={[styles.footerText, { fontSize: 7 }]}>
            This is a computer-generated quotation and does not require a physical signature.
          </Text>
        </View>

      </Page>
    </Document>
  );
}


