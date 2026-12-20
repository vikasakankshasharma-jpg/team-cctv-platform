import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { requireAdminApi } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdminApi();
    const snap = await adminDb.collection('products').get();
    const products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const addonsSnap = await adminDb.collection('addons').get();
    const addons = addonsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ products, addons });
  } catch (err: any) {
    if (err?.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
}
