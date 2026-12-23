import test from "node:test";
import assert from "node:assert/strict";
import { normalizeStorageUrl } from "../lib/storage-url";

test("rewrites legacy team-cctv-live-8294.firebasestorage.app URLs preserving path and token", () => {
  const oldUrl =
    "https://firebasestorage.googleapis.com/v0/b/team-cctv-live-8294.firebasestorage.app/o/leads%2FMFrs0ynDzgJQSkNsy1X9%2Fcompetitor%2F1793472629217-ize4h52.pdf?alt=media&token=dd841656-6eb4-4b0e-aec4-fc0f9fd4867b";
  const expected =
    "https://firebasestorage.googleapis.com/v0/b/team-cctv-prod.firebasestorage.app/o/leads%2FMFrs0ynDzgJQSkNsy1X9%2Fcompetitor%2F1793472629217-ize4h52.pdf?alt=media&token=dd841656-6eb4-4b0e-aec4-fc0f9fd4867b";

  assert.equal(normalizeStorageUrl(oldUrl), expected);
});

test("rewrites legacy appspot.com URLs and leaves active/external URLs untouched", () => {
  const appspotOld =
    "https://storage.googleapis.com/team-cctv-live-8294.appspot.com/leads/abc/quote.pdf";
  assert.equal(
    normalizeStorageUrl(appspotOld),
    "https://storage.googleapis.com/team-cctv-prod.firebasestorage.app/leads/abc/quote.pdf"
  );

  const activeUrl =
    "https://firebasestorage.googleapis.com/v0/b/team-cctv-prod.firebasestorage.app/o/quotes%2F123.pdf?alt=media&token=xyz";
  assert.equal(normalizeStorageUrl(activeUrl), activeUrl);

  const externalUrl = "https://example.com/file.pdf";
  assert.equal(normalizeStorageUrl(externalUrl), externalUrl);

  assert.equal(normalizeStorageUrl(null), "");
  assert.equal(normalizeStorageUrl(undefined), "");
  assert.equal(normalizeStorageUrl("   "), "");
});

test("ignores legacy bucket if mistakenly set in env var", () => {
  const prev = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = "team-cctv-live-8294.firebasestorage.app";
  try {
    assert.equal(
      normalizeStorageUrl(
        "https://firebasestorage.googleapis.com/v0/b/team-cctv-live-8294.firebasestorage.app/o/test.pdf"
      ),
      "https://firebasestorage.googleapis.com/v0/b/team-cctv-prod.firebasestorage.app/o/test.pdf"
    );
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    else process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = prev;
  }
});
