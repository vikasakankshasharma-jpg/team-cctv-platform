import { NextResponse } from "next/server";
import { adminDb, adminStorage, serverTimestamp } from "@/lib/firebase-admin";
import { requireRoleApi } from "@/lib/auth-server";

const ALLOWED_IMAGE_EXT = new Set(["png", "jpeg", "jpg", "webp"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

export async function GET() {
  try {
    try {
      await requireRoleApi(["super_admin", "admin", "sales_manager", "marketing_staff"]);
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snap = await adminDb.collection("marketing_templates").orderBy("created_at", "desc").limit(100).get();
    const templates = snap.docs.map(doc => {
      const data = doc.data();
      return {
        ...data,
        id: doc.id,
        created_at: (data.created_at as any)?.toDate?.()?.toISOString() || null,
      };
    });
    return NextResponse.json({ templates });
  } catch (error: any) {
    console.error("[Marketing API GET]", error);
    return NextResponse.json({ error: "Failed to load templates" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    try {
      await requireRoleApi(["super_admin", "admin", "marketing_staff"]);
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    let imageUrl = typeof body.imageUrl === "string" ? body.imageUrl : "";
    if (imageUrl && !/^https:\/\//i.test(imageUrl)) {
      return NextResponse.json({ error: "Invalid imageUrl protocol" }, { status: 400 });
    }

    // Handle validated base64 raster image upload (blocks SVG XSS and oversized payloads)
    if (body.imageBase64) {
      if (typeof body.imageBase64 !== "string") {
        return NextResponse.json({ error: "Invalid imageBase64" }, { status: 400 });
      }
      const match = body.imageBase64.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/);
      if (!match) {
        return NextResponse.json({ error: "Only PNG, JPEG, or WebP images are permitted" }, { status: 400 });
      }
      const ext = match[1].toLowerCase();
      if (!ALLOWED_IMAGE_EXT.has(ext)) {
        return NextResponse.json({ error: "Unsupported image format" }, { status: 400 });
      }
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.byteLength > MAX_UPLOAD_BYTES) {
        return NextResponse.json({ error: "Image exceeds 5MB limit" }, { status: 400 });
      }
      const mimeType = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
      const fileName = `marketing_templates/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;

      const bucket = adminStorage.bucket();
      const file = bucket.file(fileName);

      await file.save(buffer, {
        metadata: { contentType: mimeType },
      });

      await file.makePublic();
      imageUrl = file.publicUrl();
    }

    const docRef = adminDb.collection("marketing_templates").doc();
    const templateData = {
      id: docRef.id,
      name: typeof body.name === "string" ? body.name.slice(0, 120) : "Untitled Template",
      badge: typeof body.badge === "string" ? body.badge.slice(0, 40) : "Featured",
      type: "image",
      imageUrl,
      textColor: typeof body.textColor === "string" ? body.textColor : "#ffffff",
      accentColor: typeof body.accentColor === "string" ? body.accentColor : "#fbbf24",
      title: typeof body.title === "string" ? body.title.slice(0, 120) : "UPGRADE YOUR HOME SECURITY",
      subtitle: typeof body.subtitle === "string" ? body.subtitle.slice(0, 200) : "Get professional CCTV installation.",
      offerText: typeof body.offerText === "string" ? body.offerText.slice(0, 120) : "CLAIM ₹500 OFF TODAY",
      is_active: true,
      created_at: serverTimestamp(),
    };

    await docRef.set(templateData);

    return NextResponse.json({ success: true, template: templateData });
  } catch (error: any) {
    console.error("[Marketing API POST]", error);
    return NextResponse.json({ error: "Failed to create template" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    try {
      await requireRoleApi(["super_admin", "admin", "marketing_staff"]);
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id, is_active } = await req.json();
    if (!id || typeof id !== "string" || typeof is_active !== "boolean") {
      return NextResponse.json({ error: "Invalid ID or status" }, { status: 400 });
    }

    await adminDb.collection("marketing_templates").doc(id).update({
      is_active,
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[Marketing API PATCH]", error);
    return NextResponse.json({ error: "Failed to update template" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    try {
      await requireRoleApi(["super_admin", "admin", "marketing_staff"]);
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing ID" }, { status: 400 });

    await adminDb.collection("marketing_templates").doc(id).delete();

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[Marketing API DELETE]", error);
    return NextResponse.json({ error: "Failed to delete template" }, { status: 500 });
  }
}
