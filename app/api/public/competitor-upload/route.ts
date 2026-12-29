import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, adminStorage } from "@/lib/firebase-admin";
import { rateLimit } from "@/lib/rate-limit";

const MAX_BYTES = 10 * 1024 * 1024; // 10MB

function detectAllowedMime(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { mime: "application/pdf", ext: "pdf" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: "image/png", ext: "png" };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // WebP: RIFF....WEBP
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const rl = await rateLimit(req, 10, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Too many uploads. Please wait a minute." }, { status: 429 });
    }

    const formData = await req.formData();
    const leadId = String(formData.get("leadId") || "").trim();
    const file = formData.get("file");

    if (!leadId || !/^[A-Za-z0-9_-]{6,128}$/.test(leadId)) {
      return NextResponse.json({ error: "Invalid leadId" }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File must be between 1 byte and 10MB" }, { status: 400 });
    }

    // Ensure target lead exists before storing any file
    const leadSnap = await adminDb.collection("leads").doc(leadId).get();
    if (!leadSnap.exists) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectAllowedMime(buffer);
    if (!detected) {
      return NextResponse.json(
        { error: "Only valid PDF, PNG, JPEG, or WebP files are allowed" },
        { status: 400 }
      );
    }

    const token = crypto.randomUUID();
    const fileName = `leads/${leadId}/competitor/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${detected.ext}`;
    const bucket = adminStorage.bucket();
    const storageFile = bucket.file(fileName);

    await storageFile.save(buffer, {
      resumable: false,
      metadata: {
        contentType: detected.mime,
        metadata: {
          firebaseStorageDownloadTokens: token,
        },
      },
    });

    const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket.name)}/o/${encodeURIComponent(fileName)}?alt=media&token=${encodeURIComponent(token)}`;

    return NextResponse.json({
      success: true,
      url: downloadUrl,
      fileType: detected.mime === "application/pdf" ? "pdf" : "image",
      fileName: file.name,
    });
  } catch (err) {
    console.error("[Competitor Upload Error]:", err);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
