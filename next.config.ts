import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
      },
      {
        protocol: 'https',
        hostname: 'megajaipur.com',
      },
      {
        protocol: 'https',
        hostname: 'www.megajaipur.com',
      },
    ],
  },
  async redirects() {
    return [
      { source: '/admin/dashboard', destination: '/admin', permanent: true },
      { source: '/admin/price-match', destination: '/admin/leads?tab=price-match', permanent: false },
      { source: '/admin/bookings', destination: '/admin/dispatch?tab=bookings', permanent: false },
      { source: '/admin/surveys', destination: '/admin/dispatch?tab=surveys', permanent: false },
      { source: '/admin/amc', destination: '/admin/support?tab=amc', permanent: false },
      { source: '/admin/logistics', destination: '/admin/inventory?tab=stock', permanent: false },
      { source: '/admin/inventory/purchase', destination: '/admin/inventory?tab=po', permanent: false },
      { source: '/admin/inventory/ledger', destination: '/admin/inventory?tab=ledger', permanent: false },
      { source: '/admin/inventory/exceptions', destination: '/admin/inventory?tab=exceptions', permanent: false },
      { source: '/admin/operations/settlements', destination: '/admin/finance?tab=settlements', permanent: false },
      { source: '/admin/commission', destination: '/admin/finance?tab=commissions', permanent: false },
      { source: '/admin/finance/billing', destination: '/admin/finance?tab=billing', permanent: false },
      { source: '/admin/finance/exports', destination: '/admin/finance?tab=exports', permanent: false },
      { source: '/admin/analytics/profitability', destination: '/admin/analytics?tab=profitability', permanent: false },
      { source: '/admin/analytics/funnel', destination: '/admin/analytics?tab=funnel', permanent: false },
      { source: '/admin/reports/logs', destination: '/admin/staff?tab=audit', permanent: false },
      { source: '/expansion', destination: '/admin/expansion', permanent: false },
      { source: '/sys-admin/pricing', destination: '/admin/pricing', permanent: false },
      { source: '/ai-dashboard', destination: '/admin/staff?tab=ai-usage', permanent: false },
      { source: '/operations/dispatch', destination: '/admin/dispatch', permanent: false },
      { source: '/sales', destination: '/salesperson/leads', permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/googlec3126e482d87823c.html',
        destination: '/api/google-verify',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, proxy-revalidate',
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
      {
        source: '/:manifest(manifest.*\\.json)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, must-revalidate',
          },
        ],
      },
      // ── Explicit Cache Bypass for Root, Wizard, Quote & City Routes ─────────────────────
      {
        source: '/:slug(jaipur|jodhpur|kota|ajmer)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/wizard',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/quote/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, must-revalidate',
          },
        ],
      },
      // ── Security headers on all routes ───────────────────────────────────
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options',        value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy',        value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },

          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://*.razorpay.com https://www.google.com https://www.gstatic.com https://*.googleapis.com https://apis.google.com https://www.recaptcha.net https://*.firebaseapp.com https://www.googletagmanager.com https://connect.facebook.net https://apis.mappls.com https://*.mappls.com blob:",
              // script-src-elem covers dynamically injected <script src="..."> elements (Chrome 80+)
              "script-src-elem 'self' 'unsafe-inline' https://checkout.razorpay.com https://*.razorpay.com https://www.google.com https://www.gstatic.com https://*.googleapis.com https://apis.google.com https://www.recaptcha.net https://*.firebaseapp.com https://www.googletagmanager.com https://connect.facebook.net https://apis.mappls.com https://*.mappls.com blob:",
              "connect-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://lumberjack-cx.razorpay.com https://*.googleapis.com https://*.google.com https://www.google.com https://apis.google.com https://www.recaptcha.net https://*.firebaseapp.com https://*.firebasestorage.app https://vitals.vercel-insights.com https://*.sentry.io https://api.postalpincode.in https://aniket-thapa.github.io https://nominatim.openstreetmap.org https://www.googletagmanager.com https://www.google-analytics.com https://analytics.google.com https://connect.facebook.net https://www.facebook.com https://apis.mappls.com https://*.mappls.com",
              "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://www.google.com https://apis.google.com https://www.recaptcha.net https://*.firebaseapp.com",
              "img-src 'self' data: blob: https: http:",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://apis.mappls.com https://*.mappls.com",
              "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com https://apis.mappls.com https://*.mappls.com",
              "font-src 'self' data: https://fonts.gstatic.com https://apis.mappls.com https://*.mappls.com",
              "worker-src 'self' blob:",
            ].join("; ")
          },
          {
            key: 'Permissions-Policy',
            // Block microphone/camera; allow geolocation for site map feature
            value: 'camera=(), microphone=(self), geolocation=(self)',
          },
        ],
      },
      // ── Long-cache for immutable static assets ────────────────────────────
      {
        source: '/:path*\\.(ico|png|jpg|jpeg|svg|webp|avif|woff|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: "team-cctv",
  project: "cctv-platform",
  silent: true,
  widenClientFileUpload: true,
});

// Cache bust: mappls-csp-fix-v3
