import mongoose from "mongoose";

const isTransactionUnsupported = (err) =>
  err?.codeName === "IllegalOperation" ||
  /Transaction numbers are only allowed|replica set member or mongos/i.test(
    err?.message || "",
  );

let warned = false;

export async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    try {
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } catch (err) {
      if (!isTransactionUnsupported(err)) throw err;
      if (!warned) {
        warned = true;
        console.warn(
          "⚠️  MongoDB transactions غير مدعومة (standalone). التشغيل بدون transaction. استخدم replica set/Atlas للإنتاج.",
        );
      }
      return await work(null);
    }
  } finally {
    await session.endSession();
  }
}
