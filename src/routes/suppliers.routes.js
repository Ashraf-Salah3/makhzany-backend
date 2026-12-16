import { Router } from "express";
import mongoose from "mongoose";
import Supplier from "../models/Supplier.js";
import Item from "../models/Item.js";
import { runInTransaction } from "../utils/transaction.js";
import { fail } from "../utils/http.js";

const router = Router();
function cleanName(value) {
  if (typeof value !== "string" || !value.trim())
    return { error: "اسم المورد مطلوب" };
  const name = value.trim();
  if (name.length < 2 || name.length > 100)
    return { error: "اسم المورد يجب أن يكون بين 2 و100 حرف" };
  return { name };
}

function handle(res, next, err) {
  if (err.code === 11000) return fail(res, 409, "المورد موجود بالفعل");
  if (err.name === "ValidationError") return fail(res, 400, err.message);
  next(err);
}

router.get("/", async (req, res, next) => {
  try {
    const [suppliers, counts] = await Promise.all([
      Supplier.find().sort({ name: 1 }).lean(),
      Item.aggregate([{ $group: { _id: "$supplier", count: { $sum: 1 } } }]),
    ]);
    const map = new Map(counts.map((c) => [c._id, c.count]));
    const data = suppliers.map((s) => ({
      ...s,
      itemsCount: map.get(s.name) || 0,
    }));
    res.json({ status: "success", results: data.length, data });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const { name, error } = cleanName(req.body?.name);
    if (error) return fail(res, 400, error);
    const supplier = await Supplier.create({ name });
    res.status(201).json({ status: "success", data: supplier });
  } catch (err) {
    handle(res, next, err);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return fail(res, 400, "معرف المورد غير صالح");
    const { name, error } = cleanName(req.body?.name);
    if (error) return fail(res, 400, error);

    const result = await runInTransaction(async (session) => {
      const supplier = await Supplier.findById(req.params.id).session(session);
      if (!supplier) return { status: 404, message: "المورد غير موجود" };
      const oldName = supplier.name;
      supplier.name = name;
      await supplier.save({ session });
      await Item.updateMany(
        { supplier: oldName },
        { supplier: name },
        { session },
      );
      return { supplier };
    });

    if (result.status) return fail(res, result.status, result.message);
    res.json({ status: "success", data: result.supplier });
  } catch (err) {
    handle(res, next, err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return fail(res, 400, "معرف المورد غير صالح");
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) return fail(res, 404, "المورد غير موجود");

    const itemsCount = await Item.countDocuments({ supplier: supplier.name });
    if (itemsCount > 0)
      return fail(res, 400, "لا يمكن حذف المورد لأنه يحتوي على أصناف", {
        itemsCount,
      });

    await supplier.deleteOne();
    res.json({
      status: "success",
      message: "تم حذف المورد بنجاح",
      data: null,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
