/**
 * JsonLd — Structured Data for TEAM CCTV
 *
 * Injects global schema.org JSON-LD into the <head> for rich Google results:
 *   - Organization   → Global brand presence
 *   - WebSite        → Sitelinks search box eligibility
 *
 * (LocalBusiness, Service, and FAQPage schemas are now dynamically injected
 * at the city layout level via LocalBusinessSchema.tsx and FAQSchema.tsx)
 */
export function JsonLd() {
  const baseUrl = "https://cctvquotation.com";

  // ── 1. Organization ────────────────────────────────────────────────────────
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${baseUrl}/#organization`,
    name: "TEAM CCTV",
    legalName: "Team (Proprietor: Akanksha Sharma)",
    alternateName: ["CCTVQuotation", "TEAM CCTV", "Team"],
    url: baseUrl,
    logo: `${baseUrl}/logo-horizontal.jpg`,
    image: `${baseUrl}/og-image.png`,
    sameAs: [
      "https://www.justdial.com/Jaipur/Team-Cctv",
    ],
  };

  // ── 2. WebSite ────────────────────────────────────────────────────────────
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    url: baseUrl,
    name: "CCTVQuotation",
    publisher: { "@id": `${baseUrl}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${baseUrl}/wizard?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  // ── 3. LocalBusiness ────────────────────────────────────────────────────────
  const localBusinessSchema = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "name": "CCTVQuotation",
    "alternateName": ["TEAM CCTV", "Team"],
    "description": "Smart CCTV Quotation & Surveillance Platform across India. Compare CP Plus, Hikvision, Dahua & Prama packages with 18% GST invoice and doorstep installation.",
    "url": "https://cctvquotation.com",
    "telephone": "+91-97726 99395",
    "email": "support@cctvquotation.com",
    "taxID": "08CRVPS7390M1ZF",
    "vatID": "08CRVPS7390M1ZF",
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "no. S1/51, Maheshpuri, Jhotwara",
      "addressLocality": "Jaipur",
      "addressRegion": "Rajasthan",
      "postalCode": "302012",
      "addressCountry": "IN"
    },
    "geo": {
      "@type": "GeoCoordinates",
      "latitude": 26.8524,
      "longitude": 75.8203
    },
    "openingHoursSpecification": {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
      "opens": "09:00",
      "closes": "20:00"
    },
    "priceRange": "₹₹",
    "areaServed": "India",
    "sameAs": [
      "https://www.justdial.com/Jaipur/Team-Cctv",
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organization) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
      />
    </>
  );
}
