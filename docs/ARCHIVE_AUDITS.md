# Historical Audits Archive (Superseded)

> **Status:** Historical reference only. **Current system truth lives in [`docs/PRODUCTION_TRUTH.md`](./PRODUCTION_TRUTH.md), [`STATUS.md`](../STATUS.md), and [`HANDOVER.md`](../HANDOVER.md).**
> Consolidates 4 superseded audit files: `codebase-sync-audit-report.md`, `evidence_matrix.md`, `docs/ANTIGRAVITY_INITIAL_AUDIT.md`, and `docs/enterprise-audit.md`.

## 1. Enterprise Security Audit (2026-05-14 — formerly `docs/enterprise-audit.md`)
- Removed OTP plaintext logging in `app/api/auth/otp/mobile/route.ts` (P0).
- Added per-IP rate limiting + bounded cleanup eviction in `lib/rate-limit.ts` (P0/P2).
- Added Zod schema validation on OTP routes (P1).
- Remaining follow-up tracked in `docs/FUTURE_BACKLOG.md`: move hardcoded phone allowlists to env/Firestore IAM.

## 2. Go-Live Control Matrix (2026-08-29 — formerly `evidence_matrix.md`)
- Verified all 8 local E2E readiness gates (`tests/e2e-production-readiness.spec.ts`): quote immutability, payment idempotency, inventory ledger, CRM SLA, installer job lifecycle, RBAC isolation, fail-closed audit, WhatsApp triggers.
- Superseded by the automated certification suite (`213/213` checks in `npm run cert:suites` + `TEAM-CCTV-CERT-V1` manifest).

## 3. Baseline Commercial Architecture Audit (2026-09-03 — formerly `docs/ANTIGRAVITY_INITIAL_AUDIT.md`)
- Identified funnel bifurcation (Wizard vs `/quote/[leadId]`), pricing engine bifurcation (v1 vs v2), and unsafe legacy Cashfree stub.
- **Resolution:** Unified on Razorpay (`app/api/webhooks/razorpay/route.ts` fail-closed HMAC), unified Wizard → `/quote/[leadId]` → Review → Razorpay flow, and frozen `TEAM-CCTV-CERT-V1` pricing oracle manifest.

## 4. Role-Based Codebase Sync Audit (2026-09-25 — formerly `codebase-sync-audit-report.md`)
- Flagged disconnects between `leads`/`quotes` vs `jobs` fulfillment and `invoices` casing mismatches.
- **Resolution:** Standardized `jobs` as fulfillment source of truth, unified `snake_case` invoice schemas, and added cross-persona sync certification (`tests/certification/commercial/all-users-cross-sync-orchestration.test.ts`).
- **Latest Extension (2026-12-20):** Closed the Website ↔ WhatsApp split identity gap via exact canonical phone (`91XXXXXXXXXX`) joining, HMAC-signed sync codes (`/r/[code]` + `RESUME <CODE>`), and immutable `channel_transitions` ledger.
