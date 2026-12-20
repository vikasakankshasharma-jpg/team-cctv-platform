# Incident Response Runbook: TEAM CCTV Platform

> **Canonical Consolidated Runbook** (replaces duplicate `docs/devops/incident-response.md` and `docs/ops/incident-response.md`).

## 1. Detection Signals
- **Health Check:** `GET /api/health` non-200 or unexpected `gitSha`.
- **Sentry / Vercel Logs:** HTTP 5xx spikes or React runtime errors.
- **Upstash / API Budget Guard:** Rate-limit triggers or ₹1,000/mo API cap utilization alerts.
- **Customer Escalations:** WhatsApp Inbox (`Needs Reply`) or helpline `+91-9772699395`.

## 2. Severity Matrix

| Severity | Description | Target Response | Immediate Action |
| :--- | :--- | :--- | :--- |
| **SEV-0** | Site down, checkout broken, or data breach | `< 15 mins` | Roll back Vercel deploy, revoke compromised sessions, escalate to founder/CTO |
| **SEV-1** | Auth/OTP outage, pricing drift, or React crash | `< 1 hour` | Freeze affected CTA, deploy hotfix after `tsc` + `build` + `cert:suites` |
| **SEV-2** | Minor UI overlap or non-blocking bug | `< 24 hours` | Track and ship in next verified release |

## 3. Core Playbooks

### 3.1 Unauthorized Access / Credential Compromise
1. Disable suspect account (`is_active: false` in Firestore) and revoke refresh tokens via `adminAuth.revokeRefreshTokens(uid)`.
2. Rotate impacted env vars in Vercel (`FIREBASE_PRIVATE_KEY`, `RESEND_API_KEY`, `MSG91_AUTH_KEY`, `RAZORPAY_WEBHOOK_SECRET`, `OMNICHANNEL_HANDOFF_SECRET`). Note: sanitize all env vars using `cleanEnvVar()`.
3. Audit `audit_logs` for every action by the compromised actor; restore corrupted records via `docs/runbooks/disaster-recovery.md`.

### 3.2 Authentication / OTP Outage
1. Check [Firebase Status](https://status.firebase.google.com/), [Resend Status](https://resend-status.com/), and MSG91 balance inside `/admin/whatsapp` (`API & ₹1,000 Cap`).
2. Verify Vercel env values have no trailing `\r\n` corruption.
3. Never log OTP codes or secrets in server output.

### 3.3 Pricing Discrepancy
1. Run `npm run cert:manifest:verify` and `npm run cert:suites` immediately.
2. Verify internal catalog ground truth (`products` / `data/mega-products.generated.json`) — never guess prices from external assumptions.
3. Check `price_change_logs` in `/admin/pricing/logs` to trace any bulk vendor sync or manual override.

### 3.4 Dependency Vulnerabilities
Run `npm audit`, apply safe upgrades, verify `npx tsc --noEmit`, `npm run build`, and `npm run cert:suites` before deploying.

## 4. Post-Mortem
Every **SEV-0** or **SEV-1** incident requires a brief written post-mortem within 48 hours capturing root cause, fix commit SHA, and regression guard added.
