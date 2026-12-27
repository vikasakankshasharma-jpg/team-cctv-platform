/**
 * @file lib/lead-gate.ts
 * @description Single source of truth for the Quote Unlock Identity Gate.
 * Customers may only unlock actual GST-paid quotation pricing AFTER providing:
 *   1. Real Customer Name (>= 2 chars, not filler/inquiry words like "mobiles" or "rate")
 *   2. Valid 10-digit Indian Mobile Number (starts with 6-9)
 *   3. Valid 6-digit Indian PINCODE (not 000000 / 999999)
 *
 * Pure zero-dependency module — shared by Web Wizard, Server Actions, APIs & unit tests.
 */

const INVALID_NAME_TOKENS = new Set([
  "hi", "hii", "hiii", "hello", "hey", "namaste",
  "rate", "rates", "price", "prices", "pricing", "cost", "discount", "offer",
  "mobile", "mobiles", "phone", "number", "no", "contact", "call", "whatsapp", "wa",
  "cctv", "camera", "cameras", "dvr", "nvr", "wifi", "wireless", "solar",
  "quote", "quotation", "estimate", "bill", "invoice", "details", "detail", "info",
  "enquiry", "inquiry", "help", "support", "service", "install", "installation",
  "ok", "okay", "yes", "no", "test", "unknown", "customer", "client", "user", "sir", "madam", "na", "none",
]);

export function normalizeLeadMobile(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function normalizeLeadPincode(raw?: string | null): string {
  return String(raw || "").replace(/\D/g, "").slice(0, 6);
}

export function isValidCustomerName(raw?: string | null): boolean {
  const trimmed = String(raw || "").trim().replace(/\s+/g, " ");
  if (trimmed.length < 2 || trimmed.length > 100) return false;
  // Reject pure numbers / punctuation
  if (!/[a-zA-Z\u0900-\u0DFF]/.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  if (INVALID_NAME_TOKENS.has(lower)) return false;
  return true;
}

export function isValidIndianMobile(raw?: string | null): boolean {
  const clean = normalizeLeadMobile(raw);
  return /^[6-9]\d{9}$/.test(clean);
}

export function isValidIndianPincode(raw?: string | null): boolean {
  const clean = String(raw || "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  if (clean === "000000" || clean === "999999") return false;
  return /^[1-8]\d{5}$/.test(clean);
}

export interface QuoteUnlockValidation {
  ok: boolean;
  name: string;
  mobile: string;
  pincode: string;
  missing: Array<"name" | "mobile" | "pincode">;
  message: string;
}

export function validateQuoteUnlockIdentity(input: {
  customer_name?: string | null;
  mobile_number?: string | null;
  pincode?: string | null;
}): QuoteUnlockValidation {
  const name = String(input.customer_name || "").trim().replace(/\s+/g, " ");
  const mobile = normalizeLeadMobile(input.mobile_number);
  const pincode = normalizeLeadPincode(input.pincode);

  const missing: Array<"name" | "mobile" | "pincode"> = [];
  if (!isValidCustomerName(name)) missing.push("name");
  if (!isValidIndianMobile(mobile)) missing.push("mobile");
  if (!isValidIndianPincode(pincode)) missing.push("pincode");

  if (missing.length === 0) {
    return { ok: true, name, mobile, pincode, missing: [], message: "" };
  }

  let message = "Please enter your real name, 10-digit mobile number, and 6-digit PINCODE to view actual prices.";
  if (missing.length === 1 && missing[0] === "pincode") {
    message = "Please enter a valid 6-digit PINCODE to unlock actual GST-paid prices.";
  } else if (missing.length === 1 && missing[0] === "mobile") {
    message = "Please enter a valid 10-digit mobile number to unlock actual prices.";
  } else if (missing.length === 1 && missing[0] === "name") {
    message = "Please enter your real name to unlock actual prices.";
  }

  return { ok: false, name, mobile, pincode, missing, message };
}
