import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import { FIELD_RENAMES, REMOVED_FIELDS } from "./utils/legacy.js";

const COLLECTIONS = {
  items: "items",
  moves: "moves",
  categories: "categories",
};

await connectDB(process.env.MONGODB_URI);
const db = mongoose.connection.db;

for (const [key, renames] of Object.entries(FIELD_RENAMES)) {
  const col = db.collection(COLLECTIONS[key]);
  for (const [from, to] of Object.entries(renames)) {
    const r = await col.updateMany(
      { [from]: { $exists: true } },
      { $rename: { [from]: to } },
    );
    console.log(
      `${COLLECTIONS[key]}: ${from} -> ${to}  (${r.modifiedCount} وثيقة)`,
    );
  }
}
for (const [key, fields] of Object.entries(REMOVED_FIELDS)) {
  const col = db.collection(COLLECTIONS[key]);
  for (const f of fields) {
    const r = await col.updateMany(
      { [f]: { $exists: true } },
      { $unset: { [f]: "" } },
    );
    console.log(`${COLLECTIONS[key]}: حذف ${f}  (${r.modifiedCount} وثيقة)`);
  }
}

await mongoose.disconnect();
console.log("تم الترحيل بنجاح");
