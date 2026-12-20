/**
 * Recursively converts Firestore Timestamps, Dates, Maps, Sets, and null-prototype objects
 * into plain JSON-serializable values safe to pass from Next.js Server Components to Client Components.
 */
export function toPlainSerializable<T>(value: T): T {
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === "string" || t === "number" || t === "boolean") return value;
  if (value instanceof Date) return value.toISOString() as unknown as T;

  if (t === "object") {
    const anyVal = value as any;
    if (typeof anyVal.toDate === "function") {
      try {
        return anyVal.toDate().toISOString() as unknown as T;
      } catch {
        return String(anyVal) as unknown as T;
      }
    }
    if (typeof anyVal._seconds === "number" && typeof anyVal._nanoseconds === "number") {
      return new Date(anyVal._seconds * 1000).toISOString() as unknown as T;
    }
    if (typeof anyVal.seconds === "number" && typeof anyVal.nanoseconds === "number" && Object.keys(anyVal).length <= 3) {
      return new Date(anyVal.seconds * 1000).toISOString() as unknown as T;
    }
    if (Array.isArray(value)) {
      return value.map((item) => toPlainSerializable(item)) as unknown as T;
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(anyVal)) {
      if (v === undefined || typeof v === "function") continue;
      out[k] = toPlainSerializable(v);
    }
    return out as T;
  }

  return value;
}

export function serializeDoc<T extends Record<string, any> = Record<string, any>>(
  doc: { id: string; data: () => any }
): T & { id: string } {
  return toPlainSerializable({ id: doc.id, ...(doc.data() || {}) });
}
