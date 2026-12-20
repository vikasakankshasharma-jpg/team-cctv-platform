import Script from "next/script";

interface LocalBusinessSchemaProps {
  cityName: string;
  citySlug?: string;
  stateName?: string;
  brand?: string;
  residentialStartingPrice?: number;
  commercialStartingPrice?: number;
}

export default function LocalBusinessSchema({
  cityName,
  citySlug,
  stateName = "India",
  brand = "",
  residentialStartingPrice = 12686,
  commercialStartingPrice = 24999,
}: LocalBusinessSchemaProps) {
  const slug = (citySlug || cityName.toLowerCase().replace(/\s+/g, "-")).trim();
  const brandPrefix = brand ? `${brand} ` : "";
  const url = `https://cctvquotation.com/${slug}`;

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["LocalBusiness", "SecurityEquipmentInstallationService"],
        "@id": `${url}#localbusiness`,
        "name": `CCTVQuotation by TEAM CCTV — ${cityName}`,
        "legalName": "Team (Proprietor: Akanksha Sharma)",
        "image": "https://cctvquotation.com/og-image.png",
        "url": url,
        "telephone": "+91-97726 99395",
        "taxID": "08CRVPS7390M1ZF",
        "priceRange": "₹₹",
        "description": `Transparent ${brandPrefix}CCTV camera quotation and certified installation in ${cityName}, ${stateName}. 18% GST-paid hardware quotes, 100% solid pure copper cable, genuine WD Purple/SkyHawk storage, and 3-stage safe escrow.`,
        "address": {
          "@type": "PostalAddress",
          "addressLocality": cityName,
          "addressRegion": stateName,
          "addressCountry": "IN",
        },
        "areaServed": {
          "@type": "City",
          "name": cityName,
        },
        "hasOfferCatalog": {
          "@type": "OfferCatalog",
          "name": `${brandPrefix}CCTV Installation Packages in ${cityName}`,
          "itemListElement": [
            {
              "@type": "Offer",
              "priceCurrency": "INR",
              "price": residentialStartingPrice,
              "availability": "https://schema.org/InStock",
              "itemOffered": {
                "@type": "Service",
                "name": `4-Camera ${brandPrefix}HD CCTV Package with Installation`,
              },
            },
            {
              "@type": "Offer",
              "priceCurrency": "INR",
              "price": commercialStartingPrice,
              "availability": "https://schema.org/InStock",
              "itemOffered": {
                "@type": "Service",
                "name": `8-Camera ${brandPrefix}IP Network CCTV Setup`,
              },
            },
          ],
        },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          {
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": "https://cctvquotation.com",
          },
          {
            "@type": "ListItem",
            "position": 2,
            "name": `${brandPrefix}CCTV in ${cityName}`,
            "item": url,
          },
        ],
      },
    ],
  };

  return (
    <Script
      id={`schema-local-business-${slug}`}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
