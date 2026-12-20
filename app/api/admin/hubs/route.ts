import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth-server";
import { adminDb } from "@/lib/firebase-admin";
import { CreateHubSchema } from "@/lib/validators";
import { z } from "zod";

const UpdateHubSchema = CreateHubSchema.partial().extend({
  id: z.string().min(1, "Hub ID is required"),
  is_active: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireAdminApi();
    const snapshot = await adminDb.collection("hubs").orderBy("created_at", "desc").get();
    const hubs = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    return NextResponse.json(hubs);
  } catch (error: any) {
    if (error?.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdminApi();
    const body = await req.json();

    const validatedData = CreateHubSchema.parse(body);
    const now = new Date().toISOString();

    const docRef = await adminDb.collection("hubs").add({
      ...validatedData,
      is_active: true,
      created_at: now,
      updated_at: now,
    });

    return NextResponse.json({ id: docRef.id, ...validatedData, is_active: true, created_at: now, updated_at: now });
  } catch (error: any) {
    if (error?.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (error instanceof z.ZodError || error?.name === "ZodError") {
      return NextResponse.json({ error: error.issues || error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdminApi();
    const body = await req.json();
    const { id, ...updates } = UpdateHubSchema.parse(body);
    const now = new Date().toISOString();

    const ref = adminDb.collection("hubs").doc(id);
    const existing = await ref.get();
    if (!existing.exists) {
      return NextResponse.json({ error: "Hub not found" }, { status: 404 });
    }

    await ref.update({
      ...updates,
      updated_at: now,
    });

    return NextResponse.json({ id, ...existing.data(), ...updates, updated_at: now });
  } catch (error: any) {
    if (error?.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (error instanceof z.ZodError || error?.name === "ZodError") {
      return NextResponse.json({ error: error.issues || error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdminApi();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Hub ID is required" }, { status: 400 });
    }

    await adminDb.collection("hubs").doc(id).update({
      is_active: false,
      updated_at: new Date().toISOString(),
    });

    return NextResponse.json({ success: true, id });
  } catch (error: any) {
    if (error?.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
