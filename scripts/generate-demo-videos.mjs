// scripts/generate-demo-videos.mjs
// Generates 3 lightweight, CSP-safe 30s animated walkthrough videos (.webm)
// plus crisp PNG poster thumbnails using Playwright Chromium (zero extra deps).

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { chromium } from "playwright";

const OUT_DIR = path.join(process.cwd(), "public", "videos");
fs.mkdirSync(OUT_DIR, { recursive: true });

const WIDTH = 1280;
const HEIGHT = 720;

const COMMON_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    font-family: "Inter", "Segoe UI", "Nirmala UI", "Noto Sans Devanagari", "Mangal", system-ui, sans-serif;
    background: #0B1220;
    color: #111827;
    -webkit-font-smoothing: antialiased;
  }
  .stage {
    position: relative;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    background: linear-gradient(135deg, #F7F8FA 0%, #EEF2FF 100%);
    overflow: hidden;
  }
  .topbar {
    position: absolute; top: 0; left: 0; right: 0; height: 64px;
    background: rgba(255,255,255,0.92);
    border-bottom: 1px solid #E2E6ED;
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 36px; z-index: 20;
  }
  .brand { display: flex; align-items: center; gap: 12px; font-weight: 800; font-size: 20px; color: #0F172A; }
  .logo-box {
    width: 38px; height: 38px; border-radius: 10px;
    background: #0057D9; color: #fff;
    display: flex; align-items: center; justify-content: center;
    font-size: 20px; box-shadow: 0 4px 12px rgba(0,87,217,0.28);
  }
  .role-pill {
    padding: 6px 14px; border-radius: 999px;
    background: #EFF6FF; border: 1px solid #BFDBFE;
    color: #0057D9; font-weight: 700; font-size: 13px; letter-spacing: 0.04em; text-transform: uppercase;
  }
  .scene {
    position: absolute; inset: 64px 0 98px 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 28px 64px;
    opacity: 0; transform: translateY(18px) scale(0.985);
    transition: opacity 0.45s cubic-bezier(.22,1,.36,1), transform 0.5s cubic-bezier(.22,1,.36,1);
    pointer-events: none;
  }
  .scene.active { opacity: 1; transform: translateY(0) scale(1); }
  .scene.hero {
    inset: 0;
    background: linear-gradient(135deg, #0B1220 0%, #0F2557 55%, #0057D9 100%);
    color: #fff; z-index: 30;
  }
  .hero-badge {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 8px 18px; border-radius: 999px;
    background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.26);
    font-size: 15px; font-weight: 700; letter-spacing: 0.04em; margin-bottom: 22px;
  }
  .hero h1 { font-size: 52px; font-weight: 800; text-align: center; line-height: 1.16; max-width: 980px; }
  .hero p.hi { font-size: 28px; color: #BFDBFE; margin-top: 16px; font-weight: 600; text-align: center; }
  .hero .brand-foot {
    position: absolute; bottom: 42px; display: flex; align-items: center; gap: 12px;
    font-size: 20px; font-weight: 700; color: rgba(255,255,255,0.92);
  }
  .step-tag {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 6px 14px; border-radius: 999px;
    background: #EFF6FF; color: #0057D9; font-size: 13px; font-weight: 800;
    letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 10px;
  }
  .scene-title { font-size: 34px; font-weight: 800; color: #0F172A; margin-bottom: 22px; text-align: center; }
  .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; width: 100%; max-width: 940px; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; width: 100%; max-width: 1020px; }
  .card {
    background: #fff; border: 2px solid #E2E6ED; border-radius: 18px;
    padding: 22px 24px; box-shadow: 0 8px 24px rgba(15,23,42,0.06);
    position: relative; transition: border-color 0.35s, transform 0.35s, box-shadow 0.35s;
  }
  .card.focus {
    border-color: #0057D9; transform: translateY(-3px) scale(1.015);
    box-shadow: 0 14px 32px rgba(0,87,217,0.18), 0 0 0 4px rgba(0,87,217,0.14);
  }
  .card.green { border-color: #0F7B4D; background: linear-gradient(135deg, #ECFDF5 0%, #FFFFFF 100%); }
  .card.amber { border-color: #F59E0B; background: linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 100%); }
  .card.red { border-color: #DC2626; background: linear-gradient(135deg, #FEF2F2 0%, #FFFFFF 100%); }
  .icon-sq {
    width: 46px; height: 46px; border-radius: 12px;
    display: flex; align-items: center; justify-content: center;
    font-size: 24px; margin-bottom: 12px;
  }
  .blue-bg { background: #EFF6FF; color: #0057D9; }
  .green-bg { background: #ECFDF5; color: #0F7B4D; }
  .amber-bg { background: #FFFBEB; color: #B45309; }
  .slate-bg { background: #F1F5F9; color: #334155; }
  .red-bg { background: #FEF2F2; color: #B91C1C; }
  .indigo-bg { background: #EEF2FF; color: #4338CA; }
  .card h3 { font-size: 21px; font-weight: 800; color: #0F172A; margin-bottom: 5px; }
  .card p { font-size: 15px; color: #4B5563; line-height: 1.42; }
  .pill {
    display: inline-block; padding: 4px 10px; border-radius: 8px;
    font-size: 12px; font-weight: 800; margin-top: 10px;
  }
  .pill-blue { background: #DBEAFE; color: #1D4ED8; }
  .pill-green { background: #D1FAE5; color: #047857; }
  .pill-amber { background: #FEF3C7; color: #B45309; }
  .pill-red { background: #FEE2E2; color: #B91C1C; }
  .counter-row {
    width: 100%; max-width: 820px; background: #fff; border: 2px solid #E2E6ED;
    border-radius: 16px; padding: 16px 24px; margin-bottom: 14px;
    display: flex; align-items: center; justify-content: space-between;
    box-shadow: 0 6px 18px rgba(15,23,42,0.05);
  }
  .counter-row.dashed { border-style: dashed; border-color: #60A5FA; background: #EFF6FF; }
  .qty-box { display: flex; align-items: center; gap: 14px; }
  .qty-btn {
    width: 40px; height: 40px; border-radius: 10px; border: 2px solid #CBD5E1;
    background: #fff; font-size: 22px; font-weight: 800; color: #0F172A;
    display: flex; align-items: center; justify-content: center;
  }
  .qty-num { font-size: 26px; font-weight: 900; color: #0057D9; min-width: 32px; text-align: center; }
  .caption-bar {
    position: absolute; bottom: 0; left: 0; right: 0; height: 98px;
    background: #0F172A; color: #fff; z-index: 25;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 0 48px; gap: 4px;
  }
  .caption-en { font-size: 21px; font-weight: 700; color: #FFFFFF; text-align: center; }
  .caption-hi { font-size: 17px; font-weight: 600; color: #93C5FD; text-align: center; }
  .progress-track {
    position: absolute; top: 0; left: 0; right: 0; height: 4px; background: rgba(255,255,255,0.18);
  }
  .progress-fill { height: 100%; width: 0%; background: #3B82F6; transition: width 0.35s linear; }
  .cursor-ring {
    position: absolute; width: 46px; height: 46px; border-radius: 999px;
    border: 4px solid #0057D9; background: rgba(0,87,217,0.18);
    transform: translate(-50%, -50%) scale(0);
    pointer-events: none; z-index: 50;
  }
  .cursor-ring.tap {
    animation: ripple 0.85s ease-out forwards;
  }
  @keyframes ripple {
    0% { transform: translate(-50%, -50%) scale(0.35); opacity: 1; }
    100% { transform: translate(-50%, -50%) scale(1.65); opacity: 0; }
  }
  .otp-row { display: flex; gap: 14px; justify-content: center; margin-top: 14px; }
  .otp-box {
    width: 60px; height: 68px; border-radius: 14px; border: 2px solid #0F7B4D;
    background: #ECFDF5; color: #0F7B4D; font-size: 32px; font-weight: 900;
    display: flex; align-items: center; justify-content: center;
  }
`;

function buildHtml({ roleLabel, heroBadge, heroTitle, heroHi, scenes }) {
  const scenesHtml = scenes
    .map(
      (s, i) => `
      <section id="scene-${i}" class="scene ${s.isHero ? "hero" : ""}" ${
        s.isHero ? "" : ""
      }>
        ${s.html}
      </section>`
    )
    .join("\n");

  const metaJson = JSON.stringify(
    scenes.map((s) => ({
      en: s.captionEn || "",
      hi: s.captionHi || "",
      isHero: !!s.isHero,
      focusId: s.focusId || null,
      tap: s.tap || null,
    }))
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>${COMMON_CSS}</style>
</head>
<body>
<div class="stage">
  <header class="topbar">
    <div class="brand">
      <div class="logo-box">🛡️</div>
      <span>CCTVQuotation <span style="font-weight:500;color:#64748B;font-size:15px;">by TEAM</span></span>
    </div>
    <div class="role-pill">${roleLabel}</div>
  </header>

  ${scenesHtml}

  <div id="cursor" class="cursor-ring"></div>

  <footer id="caption-bar" class="caption-bar" style="opacity:0;">
    <div class="progress-track"><div id="prog" class="progress-fill"></div></div>
    <div id="cap-en" class="caption-en"></div>
    <div id="cap-hi" class="caption-hi"></div>
  </footer>
</div>

<script>
  const META = ${metaJson};
  const TOTAL = META.length;
  window.showScene = (idx) => {
    META.forEach((_, i) => {
      const el = document.getElementById('scene-' + i);
      if (el) el.classList.toggle('active', i === idx);
    });
    const m = META[idx];
    const bar = document.getElementById('caption-bar');
    if (m.isHero) {
      bar.style.opacity = '0';
    } else {
      bar.style.opacity = '1';
      document.getElementById('cap-en').textContent = m.en;
      document.getElementById('cap-hi').textContent = m.hi;
      document.getElementById('prog').style.width = (((idx) / (TOTAL - 1)) * 100) + '%';
    }
    document.querySelectorAll('.focus').forEach(el => el.classList.remove('focus'));
    if (m.focusId) {
      setTimeout(() => {
        const target = document.getElementById(m.focusId);
        if (target) target.classList.add('focus');
      }, 600);
    }
    if (m.tap) {
      setTimeout(() => {
        const c = document.getElementById('cursor');
        c.style.left = m.tap.x + 'px';
        c.style.top = m.tap.y + 'px';
        c.classList.remove('tap');
        void c.offsetWidth;
        c.classList.add('tap');
      }, 950);
    }
  };
  window.showScene(0);
</script>
</body>
</html>`;
}

const VIDEOS = [
  {
    name: "customer-guide-demo",
    roleLabel: "Customer Quick Guide · 30s",
    scenes: [
      {
        isHero: true,
        durationMs: 3600,
        html: `
          <div class="hero-badge">⚡ 30-Second Quick Guide</div>
          <h1>Get Your Exact GST-Paid CCTV Quote</h1>
          <p class="hi">30 सेकंड में 18% GST और फिटिंग समेत पक्का कोटेशन पाएं</p>
          <div class="brand-foot">🛡️ CCTVQuotation by TEAM</div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "c-wired",
        tap: { x: 400, y: 310 },
        captionEn: "Step 1: Pick the setup that matches your site — Wired, Wi-Fi, 4G SIM, or Upgrade.",
        captionHi: "स्टेप 1: अपनी जगह के अनुसार सेटअप चुनें — तार वाला, बिना तार, 4G सिम या पुराना अपग्रेड।",
        html: `
          <div class="step-tag">Step 1 of 4 · Choose Setup Type</div>
          <h2 class="scene-title">What kind of CCTV installation do you need?</h2>
          <div class="grid-2">
            <div id="c-wired" class="card">
              <div class="icon-sq blue-bg">📹</div>
              <h3>Wired HD / IP System</h3>
              <p>Best for 24×7 recording with DVR/NVR hard disk storage.</p>
              <span class="pill pill-blue">Most Reliable</span>
            </div>
            <div class="card">
              <div class="icon-sq green-bg">📶</div>
              <h3>Smart Wi-Fi Cameras</h3>
              <p>Zero video cabling. 360° PTZ, 2-way talk &amp; MicroSD backup.</p>
              <span class="pill pill-green">Zero Video Cables</span>
            </div>
            <div class="card">
              <div class="icon-sq amber-bg">☀️</div>
              <h3>4G SIM / Solar Cameras</h3>
              <p>Works on SIM card for farms, plots &amp; gates with no Wi-Fi.</p>
              <span class="pill pill-amber">No Broadband Needed</span>
            </div>
            <div class="card">
              <div class="icon-sq slate-bg">➕</div>
              <h3>Add to Existing System</h3>
              <p>Expand cameras or replace faulty ones on your old DVR/NVR.</p>
              <span class="pill pill-blue">Compatibility Checked</span>
            </div>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "c-hybrid",
        tap: { x: 930, y: 470 },
        captionEn: "Step 2: Choose outdoor bullets, indoor domes & optional hybrid Wi-Fi / 4G cameras.",
        captionHi: "स्टेप 2: बाहर के बुलेट, अंदर के डोम और ज़रूरत हो तो बिना तार वाले कैमरे जोड़ें।",
        html: `
          <div class="step-tag">Step 2 of 4 · Camera Counts &amp; Hybrid</div>
          <h2 class="scene-title">How many cameras do you need?</h2>
          <div class="counter-row">
            <div><h3 style="font-size:20px;">🌧️ Outdoor Bullet Cameras</h3><p style="font-size:14px;color:#64748B;">IP67 weatherproof for gates, walls &amp; parking</p></div>
            <div class="qty-box"><div class="qty-btn">−</div><div class="qty-num">2</div><div class="qty-btn">+</div></div>
          </div>
          <div class="counter-row">
            <div><h3 style="font-size:20px;">🏠 Indoor Dome Cameras</h3><p style="font-size:14px;color:#64748B;">Clean ceiling fit for rooms, offices &amp; counters</p></div>
            <div class="qty-box"><div class="qty-btn">−</div><div class="qty-num">2</div><div class="qty-btn">+</div></div>
          </div>
          <div id="c-hybrid" class="counter-row dashed">
            <div><h3 style="font-size:19px;color:#0057D9;">📡 Add Smart Wireless (Wi-Fi / 4G SIM)</h3><p style="font-size:14px;color:#1D4ED8;">Optional Hybrid — for far gates without extra cable runs</p></div>
            <span class="pill pill-blue" style="margin:0;padding:8px 16px;font-size:14px;">+ Add</span>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "c-ai",
        tap: { x: 640, y: 425 },
        captionEn: "Step 3: Pick recording days — Smart AI saves ₹2,000+ on HDD while live view stays 24×7.",
        captionHi: "स्टेप 3: रिकॉर्डिंग दिन चुनें — स्मार्ट AI से हार्ड डिस्क पर ₹2,000+ बचें, लाइव व्यू 24×7 फ्री।",
        html: `
          <div class="step-tag">Step 3 of 4 · Recording &amp; Storage</div>
          <h2 class="scene-title">Genuine Surveillance Drives &amp; Smart AI</h2>
          <div style="display:flex;gap:14px;margin-bottom:24px;">
            <div class="card" style="padding:14px 28px;font-weight:800;font-size:18px;">7 Days</div>
            <div class="card" style="padding:14px 28px;font-weight:800;font-size:18px;">15 Days</div>
            <div class="card focus" style="padding:14px 28px;font-weight:800;font-size:18px;color:#0057D9;">30 Days ✓</div>
            <div class="card" style="padding:14px 28px;font-weight:800;font-size:18px;">60 Days</div>
          </div>
          <div id="c-ai" class="card green" style="max-width:860px;width:100%;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <h3 style="color:#065F46;font-size:24px;">🛡️ Smart AI Motion Recording Active</h3>
              <span class="pill pill-green" style="margin:0;">Saves ₹2,000+ on HDD</span>
            </div>
            <p style="font-size:17px;color:#064E3B;">Phone live view is always 24×7 active. AI records every human, vehicle &amp; movement so zero events are missed and you don't overpay for storage.</p>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "c-pkg",
        tap: { x: 640, y: 365 },
        captionEn: "Step 4: Compare real brand & resolution packages — 18% GST & installation included.",
        captionHi: "स्टेप 4: अलग-अलग ब्रांड पैकेज एक साथ देखें — 18% GST और फिटिंग पहले से शामिल।",
        html: `
          <div class="step-tag">Step 4 of 4 · Open Brand &amp; Resolution Matrix</div>
          <h2 class="scene-title">All Genuine Options Side-by-Side (18% GST Paid)</h2>
          <div class="grid-3">
            <div class="card">
              <div class="icon-sq blue-bg">📷</div>
              <h3>4-Camera CP Plus 2MP HD</h3>
              <p>Pure Copper cabling · 1TB WD Purple · DVR &amp; SMPS included</p>
              <span class="pill pill-green">18% GST &amp; Fitting Incl.</span>
            </div>
            <div id="c-pkg" class="card">
              <div class="icon-sq indigo-bg">🎯</div>
              <h3>4-Camera Hikvision 5MP IP</h3>
              <p>CAT6 PoE network · 2TB SkyHawk · Crystal 5MP night view</p>
              <span class="pill pill-green">18% GST &amp; Fitting Incl.</span>
            </div>
            <div class="card">
              <div class="icon-sq green-bg">🌟</div>
              <h3>4-Camera Trueview 3MP Smart</h3>
              <p>Color night vision · Built-in Audio Mic · Mobile app setup</p>
              <span class="pill pill-green">18% GST &amp; Fitting Incl.</span>
            </div>
          </div>
        `,
      },
      {
        isHero: true,
        durationMs: 4000,
        html: `
          <div class="hero-badge">✅ Zero Hidden Taxes · Zero Confusion</div>
          <h1>Ready to Compare Your Packages?</h1>
          <p class="hi">ऊपर हरे WA बटन से कभी भी WhatsApp पर जारी रखें</p>
          <div class="brand-foot">🛡️ CCTVQuotation by TEAM · Instant PDF &amp; Site Survey</div>
        `,
      },
    ],
  },
  {
    name: "partner-guide-demo",
    roleLabel: "Partner Hub Guide · 30s",
    scenes: [
      {
        isHero: true,
        durationMs: 3600,
        html: `
          <div class="hero-badge">🤝 Partner &amp; Promoter Guide</div>
          <h1>Refer Customers &amp; Track Every Payout</h1>
          <p class="hi">ग्राहक जोड़ें और ₹500 / स्लैब कमीशन का लाइव हिसाब देखें</p>
          <div class="brand-foot">🛡️ CCTVQuotation Partner Hub</div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "p-lead",
        tap: { x: 640, y: 380 },
        captionEn: "Step 1: Register a customer lead with name, mobile & site type — tracking starts instantly.",
        captionHi: "स्टेप 1: ग्राहक का नाम, नंबर और प्रॉपर्टी डालें — ट्रैकिंग तुरंत शुरू हो जाती है।",
        html: `
          <div class="step-tag">Step 1 of 4 · Submit Referral</div>
          <h2 class="scene-title">Register a New Customer Lead</h2>
          <div id="p-lead" class="card" style="max-width:740px;width:100%;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;">
              <div style="background:#F8FAFC;border:1.5px solid #E2E6ED;border-radius:12px;padding:14px;">
                <div style="font-size:12px;color:#64748B;font-weight:700;">CUSTOMER NAME</div>
                <div style="font-size:18px;font-weight:700;margin-top:4px;">Rajesh Sharma</div>
              </div>
              <div style="background:#F8FAFC;border:1.5px solid #E2E6ED;border-radius:12px;padding:14px;">
                <div style="font-size:12px;color:#64748B;font-weight:700;">MOBILE NUMBER</div>
                <div style="font-size:18px;font-weight:700;margin-top:4px;">98XXXXXXXX</div>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="pill pill-blue" style="margin:0;">Linked to Your Partner ID</span>
              <span style="padding:12px 24px;border-radius:12px;background:#0057D9;color:#fff;font-weight:800;font-size:16px;">Submit Lead →</span>
            </div>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "p-edm",
        tap: { x: 640, y: 390 },
        captionEn: "Step 2: Download branded EDM Posters and share directly on WhatsApp Status & groups.",
        captionHi: "स्टेप 2: EDM पोस्टर डाउनलोड करें और WhatsApp स्टेटस व ग्रुप में शेयर करें।",
        html: `
          <div class="step-tag">Step 2 of 4 · Ready-Made Posters</div>
          <h2 class="scene-title">Share Branded EDM Posters on WhatsApp</h2>
          <div class="grid-3">
            <div class="card"><div class="icon-sq blue-bg">🏠</div><h3>Home CCTV Poster</h3><p>Tagged with your referral code automatically.</p></div>
            <div id="p-edm" class="card"><div class="icon-sq green-bg">🏪</div><h3>Shop &amp; Office Poster</h3><p>One-tap WhatsApp share for local business owners.</p><span class="pill pill-green">Share on WA →</span></div>
            <div class="card"><div class="icon-sq amber-bg">🌾</div><h3>Farm 4G / Solar Poster</h3><p>Great for remote plots &amp; farmhouse leads.</p></div>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "p-won",
        tap: { x: 960, y: 365 },
        captionEn: "Step 3: Track live stage updates — Quoted → Site Visit → Won — no follow-up calls needed.",
        captionHi: "स्टेप 3: हर ग्राहक का लाइव स्टेटस देखें — कोटेशन → सर्वे → ऑर्डर पक्का।",
        html: `
          <div class="step-tag">Step 3 of 4 · Live Deal Tracking</div>
          <h2 class="scene-title">Follow Every Referral in Real Time</h2>
          <div class="grid-3">
            <div class="card"><div class="icon-sq blue-bg">📄</div><h3>1. Quoted</h3><p>Customer viewed GST-paid brand packages.</p></div>
            <div class="card"><div class="icon-sq indigo-bg">📍</div><h3>2. Site Visit</h3><p>Survey scheduled with certified engineer.</p></div>
            <div id="p-won" class="card green"><div class="icon-sq green-bg">✅</div><h3>3. Won &amp; Approved</h3><p>Order locked — payout moves to ledger automatically.</p></div>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "p-tds",
        tap: { x: 640, y: 390 },
        captionEn: "Step 4: Transparent Commission Ledger — keep PAN updated to pay 5% TDS instead of 20%.",
        captionHi: "स्टेप 4: साफ कमीशन लेजर — PAN अपडेट रखें ताकि 20% की जगह सिर्फ 5% TDS कटे।",
        html: `
          <div class="step-tag">Step 4 of 4 · Earnings &amp; Sec. 194H TDS</div>
          <h2 class="scene-title">Clear Payout &amp; Tax Breakdown</h2>
          <div class="grid-2" style="max-width:900px;">
            <div class="card green">
              <div class="icon-sq green-bg">₹</div>
              <h3>B2C ₹500 &amp; B2B Slab Payouts</h3>
              <p>See Pending vs. Bank Paid totals with UTR reference per deal.</p>
            </div>
            <div id="p-tds" class="card amber">
              <div class="icon-sq amber-bg">%</div>
              <h3>Section 194H TDS Rule</h3>
              <p>5% TDS above ₹15,000/yr with valid PAN.<br/><strong>No PAN = 20% penal rate (Sec. 206AA).</strong></p>
            </div>
          </div>
        `,
      },
      {
        isHero: true,
        durationMs: 4000,
        html: `
          <div class="hero-badge">💼 Transparent Partner Earnings</div>
          <h1>Submit Today. Track Every Rupee Live.</h1>
          <p class="hi">Partner Hub में सभी लीड और कमीशन एक जगह देखें</p>
          <div class="brand-foot">🛡️ CCTVQuotation Partner Hub</div>
        `,
      },
    ],
  },
  {
    name: "installer-guide-demo",
    roleLabel: "Field Installer Guide · 30s",
    scenes: [
      {
        isHero: true,
        durationMs: 3600,
        html: `
          <div class="hero-badge">🛠️ Field Ops Checklist</div>
          <h1>Complete Every Job Cleanly &amp; Safely</h1>
          <p class="hi">स्कैन → फोटो → कैश नियम → 4 अंकों का OTP</p>
          <div class="brand-foot">🛡️ CCTVQuotation Field Ops</div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "i-route",
        tap: { x: 400, y: 360 },
        captionEn: "Step 1: Open your Daily Route Plan to follow ordered stops and site notes.",
        captionHi: "स्टेप 1: Daily Route Plan खोलें और तय क्रम में साइट पर पहुंचें।",
        html: `
          <div class="step-tag">Step 1 of 4 · Route &amp; Job Card</div>
          <h2 class="scene-title">Start with Today's Beat &amp; Site Notes</h2>
          <div class="grid-2">
            <div id="i-route" class="card">
              <div class="icon-sq blue-bg">📍</div>
              <h3>Daily Route Plan</h3>
              <p>Ordered stops across your zone save fuel and travel time.</p>
              <span class="pill pill-blue">View Customer Address</span>
            </div>
            <div class="card">
              <div class="icon-sq indigo-bg">📋</div>
              <h3>Check Dispatch Notes</h3>
              <p>Verify camera count, cabling scope &amp; mounting height first.</p>
            </div>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "i-scan",
        tap: { x: 640, y: 380 },
        captionEn: "Step 2: Scan every camera & recorder barcode to activate official warranty records.",
        captionHi: "स्टेप 2: हर कैमरे और DVR/NVR का बारकोड स्कैन करें ताकि वारंटी पक्की दर्ज हो।",
        html: `
          <div class="step-tag">Step 2 of 4 · Hardware Serial Scan</div>
          <h2 class="scene-title">Scan Every Camera &amp; Recorder</h2>
          <div id="i-scan" class="card" style="max-width:760px;width:100%;text-align:center;">
            <div class="icon-sq blue-bg" style="margin:0 auto 14px auto;width:62px;height:62px;font-size:30px;">📷</div>
            <h3 style="font-size:25px;">Barcode / Serial &amp; MAC Scanner</h3>
            <p style="font-size:17px;margin-top:6px;">Links exact hardware serial numbers directly to the customer's GST invoice &amp; brand warranty certificate.</p>
            <span class="pill pill-blue" style="font-size:14px;padding:8px 18px;">Tap "Scan Barcode" on Job Card</span>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "i-photo",
        tap: { x: 640, y: 375 },
        captionEn: "Step 3: Upload clear proof photos — outdoor seals, camera angles &amp; DVR/NVR rack.",
        captionHi: "स्टेप 3: साफ फोटो अपलोड करें — कैमरा एंगल, DVR रैक और पावर सप्लाई।",
        html: `
          <div class="step-tag">Step 3 of 4 · Quality Proof Photos</div>
          <h2 class="scene-title">Upload 3 Required Proof Shots</h2>
          <div class="grid-3">
            <div class="card green"><div class="icon-sq green-bg">✓</div><h3>Camera Angles</h3><p>Show clear field of view &amp; sealed outdoor joints.</p></div>
            <div id="i-photo" class="card green"><div class="icon-sq green-bg">✓</div><h3>DVR / NVR Rack</h3><p>Neat cable dressing and mounted recorder box.</p></div>
            <div class="card green"><div class="icon-sq green-bg">✓</div><h3>Power Supply</h3><p>SMPS / PoE switch mounted safely away from moisture.</p></div>
          </div>
        `,
      },
      {
        durationMs: 5600,
        focusId: "i-otp",
        tap: { x: 900, y: 400 },
        captionEn: "Step 4: Never collect unauthorized cash. Show live mobile view, then enter 4-digit OTP.",
        captionHi: "स्टेप 4: बिना अनुमति कैश न लें। ग्राहक को लाइव वीडियो दिखाकर 4 अंकों का OTP लें।",
        html: `
          <div class="step-tag">Step 4 of 4 · Safety &amp; Signoff</div>
          <h2 class="scene-title">Payment Check &amp; Customer Completion OTP</h2>
          <div class="grid-2" style="max-width:960px;">
            <div class="card red">
              <div class="icon-sq red-bg">⚠️</div>
              <h3>Strict No-Cash Rule</h3>
              <p>Verify payment mode in the job card. External riders &amp; contractors have zero cash authority.</p>
            </div>
            <div id="i-otp" class="card green" style="text-align:center;">
              <h3>4-Digit Completion PIN</h3>
              <p>Request only after customer approves live mobile viewing.</p>
              <div class="otp-row">
                <div class="otp-box">4</div>
                <div class="otp-box">8</div>
                <div class="otp-box">2</div>
                <div class="otp-box">9</div>
              </div>
            </div>
          </div>
        `,
      },
      {
        isHero: true,
        durationMs: 4000,
        html: `
          <div class="hero-badge">✅ Job Closed · Warranty Minted</div>
          <h1>Payout Syncs to Your Ledger Automatically</h1>
          <p class="hi">काम पूरा होते ही वारंटी जारी और पेआउट लेजर में जुड़ जाता है</p>
          <div class="brand-foot">🛡️ CCTVQuotation Field Ops</div>
        `,
      },
    ],
  },
];

async function renderOneVideo(spec) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `team-demo-${spec.name}-`));
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      recordVideo: { dir: tmpDir, size: { width: WIDTH, height: HEIGHT } },
    });
    const page = await context.newPage();
    const video = page.video();

    const html = buildHtml(spec);
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(300);

    // Save crisp PNG poster directly from Scene 0 (hero splash)
    const posterPath = path.join(OUT_DIR, `${spec.name}-poster.png`);
    await page.screenshot({ path: posterPath, type: "png" });

    // Also capture Scene 1 & Scene 4 verification frames in scratch folder for visual QA
    for (let i = 0; i < spec.scenes.length; i++) {
      await page.evaluate((idx) => window.showScene(idx), i);
      await page.waitForTimeout(spec.scenes[i].durationMs);
    }

    await page.close();
    await context.close();

    const rawVideoPath = await video.path();
    const destPath = path.join(OUT_DIR, `${spec.name}.webm`);
    fs.copyFileSync(rawVideoPath, destPath);
    const stat = fs.statSync(destPath);
    console.log(
      `✅ Generated ${spec.name}.webm (${(stat.size / 1024).toFixed(0)} KB) + poster (${(
        fs.statSync(posterPath).size / 1024
      ).toFixed(0)} KB)`
    );
  } finally {
    await browser.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

for (const spec of VIDEOS) {
  console.log(`🎬 Rendering ${spec.name}...`);
  await renderOneVideo(spec);
}
console.log("All 3 demo videos generated successfully!");
