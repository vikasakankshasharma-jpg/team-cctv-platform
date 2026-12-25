"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updatePriorityScore = void 0;
const functions = require("firebase-functions");
const admin = require("firebase-admin");
const db = admin.firestore();
const INVALID_SLUGS = new Set([
    "",
    "unknown",
    "na",
    "n-a",
    "none",
    "null",
    "undefined",
    "other",
]);
const STATE_PLACEHOLDERS = new Set([
    "andhra pradesh", "arunachal pradesh", "assam", "bihar", "chhattisgarh",
    "chattisgarh", "gujarat", "haryana", "himachal pradesh", "jharkhand",
    "karnataka", "kerala", "madhya pradesh", "maharashtra", "manipur",
    "meghalaya", "mizoram", "nagaland", "north east", "odisha", "punjab",
    "rajasthan", "sikkim", "tamil nadu", "telangana", "tripura",
    "uttar pradesh", "uttarakhand", "west bengal", "jammu & kashmir",
    "jammu and kashmir", "ladakh",
]);
const normalizeState = (val) => {
    const s = String(val || "").trim();
    const l = s.toLowerCase();
    if (!s || INVALID_SLUGS.has(l))
        return "";
    if (l === "chattisgarh" || l === "chhatisgarh")
        return "Chhattisgarh";
    if (l === "orissa")
        return "Odisha";
    if (l === "jammu and kashmir")
        return "Jammu & Kashmir";
    return s;
};
/**
 * Cloud Function: updatePriorityScore
 * Trigger: onDocumentWritten for "leads/{leadId}"
 * Purpose: Maintains accurate waitlist and confirmed counts per city in "service_areas"
 *          and recalculates the Priority Score.
 */
exports.updatePriorityScore = functions.firestore
    .document("leads/{leadId}")
    .onWrite(async (change, context) => {
    const beforeData = change.before.exists ? change.before.data() : null;
    const afterData = change.after.exists ? change.after.data() : null;
    // Prefer authentic specific city/district fields; never fall back to "Unknown" or state placeholders
    const candidates = [
        afterData?.city,
        afterData?.address?.city,
        afterData?.detected_district,
        afterData?.detected_city,
        beforeData?.city,
        beforeData?.detected_city,
    ]
        .map((v) => String(v || "").trim())
        .filter((v) => v && !INVALID_SLUGS.has(v.toLowerCase()));
    const cityData = candidates.find((v) => !STATE_PLACEHOLDERS.has(v.toLowerCase())) || "";
    if (!cityData)
        return;
    const citySlug = cityData.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    if (!citySlug || INVALID_SLUGS.has(citySlug) || STATE_PLACEHOLDERS.has(cityData.toLowerCase())) {
        return;
    }
    // Recalculate leads for this city across detected_city and city fields
    const [detectedSnap, citySnap] = await Promise.all([
        db.collection("leads").where("detected_city", "==", cityData).get(),
        db.collection("leads").where("city", "==", cityData).get(),
    ]);
    const uniqueDocs = new Map();
    detectedSnap.docs.forEach((doc) => uniqueDocs.set(doc.id, doc.data()));
    citySnap.docs.forEach((doc) => uniqueDocs.set(doc.id, doc.data()));
    let waitlistCount = 0;
    let confirmedCount = 0;
    uniqueDocs.forEach((data) => {
        if (data.status !== "won" && data.status !== "lost") {
            waitlistCount++;
            if (data.waitlist_confirmed === true) {
                confirmedCount++;
            }
        }
    });
    // Fetch impressions
    const impressionsDoc = await db.collection("city_impressions").doc(citySlug).get();
    const impressionsData = impressionsDoc.data();
    const looks = impressionsData?.total_lookups || 0;
    // Calculate priority score: (Looks × 0.2) + (Leads × 0.5) + (Confirmed × 0.3)
    const priorityScore = (looks * 0.2) + (waitlistCount * 0.5) + (confirmedCount * 0.3);
    // Update the service_areas document
    const resolvedState = normalizeState(afterData?.state || afterData?.detected_state || beforeData?.state);
    await db.collection("service_areas").doc(citySlug).set({
        city: cityData,
        ...(resolvedState ? { state: resolvedState } : {}),
        waitlist_count: waitlistCount,
        confirmed_count: confirmedCount,
        priority_score: parseFloat(priorityScore.toFixed(2)),
        updated_at: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    console.log(`Updated priority score for ${citySlug}: ${priorityScore}`);
});
//# sourceMappingURL=updatePriorityScore.js.map