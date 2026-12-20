# Disaster Recovery & Firestore Backup Runbook

> **Canonical Consolidated Runbook** (replaces duplicate `docs/devops/disaster-recovery.md`, `docs/ops/disaster-recovery.md`, and `runbooks/BACKUP_RESTORE.md`).
> **Live Production Domain:** `https://cctvquotation.com` (Vercel + Firebase/Firestore + Razorpay + MSG91).

## 1. Core Infrastructure & Backup Posture

| Component | Provider | Recovery / Backup Method |
| :--- | :--- | :--- |
| **Database (Firestore)** | Firebase / GCP | Enable **7-day Point-in-Time Recovery (PITR)** + scheduled daily GCS exports (`gs://secure-easy-backups`) |
| **Auth** | Firebase Auth | Immutable UID mappings + admin claims recovery via Admin SDK |
| **File Storage** | Firebase Storage | Bucket versioning enabled |
| **App Hosting** | Vercel | Git-backed deployments from `origin/master` (instant rollback to previous deployment) |
| **Rate-Limit Cache** | Upstash Redis | Globally replicated (fail-open fallback) |
| **Payments** | Razorpay | Webhook replay + idempotency ledger (`payment_history`, `razorpay_webhook_events`) |

## 2. Firestore Backup & Point-in-Time Restore

```bash
# Manual export to GCS backup bucket
gcloud firestore export gs://[BACKUP_BUCKET]/daily-$(date +%Y-%m-%d) --project [PROJECT_ID]

# Restore from export (CAUTION: overwrites documents with matching IDs)
gcloud firestore import gs://[BACKUP_BUCKET]/[BACKUP_ID]/ --project [PROJECT_ID]

# PITR restore to a separate database before cutover
gcloud firestore databases restore --source-backup=<backup_id> --destination-database=secure-easy-restored
```

### Inventory-Only Corruption
If the Inventory Master is corrupted while the immutable `stock_ledger` remains intact:
1. Do **not** overwrite master counts manually.
2. Inspect discrepancies via `/admin/inventory/exceptions` and run `GET /api/inventory/reconcile`.
3. Only restore from backup if the ledger itself is affected.

## 3. Infrastructure & Provider Failover

| Component | Failure Mode | Mitigation |
| :--- | :--- | :--- |
| **Vercel / Domain** | Outage or bad deploy | Promote previous known-good Vercel deployment from `origin/master` (see `tests/certification/release-safety/ROLLBACK_PLAYBOOK.md`). Confirm `/api/health` returns `200 healthy`. |
| **MSG91 / Meta WhatsApp** | Template / OTP delay | Fall back to email OTP via Resend or helpline `+91-9772699395`. Web Wizard quotes continue working independently (`Resume #CODE` stays valid 7 days). |
| **Resend (Email OTP)** | Delivery outage | Monitor [Resend Status](https://resend-status.com/); switch to WhatsApp / SMS OTP verification. |
| **Razorpay** | Checkout timeout | Leads & immutable quote snapshots remain saved in Firestore; retry online checkout (never collect unapproved cash). |
| **Firebase Auth** | Global outage | Public quotation & catalog pages degrade gracefully; admin logins resume when Firebase recovers. |

## 4. Post-Incident Verification
1. Check `https://cctvquotation.com/api/health` (`status: healthy`, expected `gitSha`).
2. Inspect `audit_logs` in Firestore to verify no unauthorized mutations.
3. Run `npm run cert:manifest:verify` and `npm run cert:suites` locally before pushing any recovery patch.
