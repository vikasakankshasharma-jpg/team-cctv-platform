require('dotenv').config({ path: '.env.local' });
const admin = require('firebase-admin');

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
let privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');

if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON))
  });
} else {
  admin.initializeApp({
    credential: admin.credential.cert({ projectId, clientEmail, privateKey })
  });
}

const db = admin.firestore();

async function seedVendors() {
  const defaultVendors = [
    {
      id: "mega_compu_world",
      name: "Mega Compu World",
      prefix: "MCW",
      is_default: true,
      description: "Primary CCTV Wholesale Distributor in Jaipur (megajaipur.com)",
      created_at: admin.firestore.FieldValue.serverTimestamp()
    },
    {
      id: "prama_india",
      name: "Prama India Direct",
      prefix: "PRM",
      is_default: false,
      description: "Prama India Security Products",
      created_at: admin.firestore.FieldValue.serverTimestamp()
    },
    {
      id: "hikvision_direct",
      name: "Hikvision India",
      prefix: "HIK",
      is_default: false,
      description: "Hikvision Distribution Channel",
      created_at: admin.firestore.FieldValue.serverTimestamp()
    },
    {
      id: "cpplus_direct",
      name: "CP PLUS Direct",
      prefix: "CPP",
      is_default: false,
      description: "CP PLUS Aditya Infotech Network",
      created_at: admin.firestore.FieldValue.serverTimestamp()
    }
  ];

  for (const v of defaultVendors) {
    const docRef = db.collection("vendors").doc(v.id);
    const existing = await docRef.get();
    if (!existing.exists) {
      await docRef.set(v);
      console.log(`Seeded vendor: ${v.name} (${v.prefix}) with ID ${v.id}`);
    } else {
      await docRef.update({
        is_default: v.is_default,
        prefix: v.prefix,
        name: v.name
      });
      console.log(`Updated existing vendor: ${v.name}`);
    }
  }

  console.log("Vendors seeded successfully!");
}

seedVendors()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Failed to seed vendors:", err);
    process.exit(1);
  });
