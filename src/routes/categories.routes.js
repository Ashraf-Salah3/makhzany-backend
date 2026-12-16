import { Router } from "express";
import mongoose from "mongoose";
import Item from "../models/Item.js";
import Category from "../models/Category.js";
import { fail, ok } from "../utils/http.js";

const router = Router();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function cleanName(value) {
  if (typeof value !== "string" || !value.trim())
    return { error: "اسم الفئة مطلوب" };
  const name = value.trim();
  if (name.length < 2 || name.length > 50)
    return { error: "اسم الفئة يجب أن يكون بين 2 و50 حرفًا" };
  return { name };
}

const checkId = (res, id) =>
  mongoose.isValidObjectId(id) ? true : fail(res, 400, "معرف الفئة غير صالح");

router.get("/", async (req, res, next) => {
  try {
    const { search } = req.query;
    const filter = {};
    if (typeof search === "string" && search.trim()) {
      filter.name = { $regex: escapeRegex(search.trim()), $options: "i" };
    }

    const [categories, counts] = await Promise.all([
      Category.find(filter).lean(),
      Item.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
    ]);
    const countByName = new Map(counts.map((c) => [c._id, c.count]));

    const data = categories
      .map((c) => ({ ...c, itemsCount: countByName.get(c.name) || 0 }))
      .sort(
        (a, b) => b.itemsCount - a.itemsCount || a.name.localeCompare(b.name, "ar"),
      );

    res.json({ status: "success", results: data.length, data });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    if (checkId(res, req.params.id) !== true) return;
    const category = await Category.findById(req.params.id);
    if (!category) return fail(res, 404, "الفئة غير موجودة");
    ok(res, category);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const { name, error } = cleanName(req.body?.name);
    if (error) return fail(res, 400, error);
    if (await Category.exists({ name }))
      return fail(res, 409, "الفئة موجودة بالفعل");

    ok(res, await Category.create({ name }), {}, 201);
  } catch (err) {
    next(err);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    if (checkId(res, req.params.id) !== true) return;
    const { name, error } = cleanName(req.body?.name);
    if (error) return fail(res, 400, error);

    const category = await Category.findById(req.params.id);
    if (!category) return fail(res, 404, "الفئة غير موجودة");
    if (await Category.exists({ name, _id: { $ne: category._id } }))
      return fail(res, 409, "الفئة موجودة بالفعل");

    const oldName = category.name;
    category.name = name;
    await category.save();
    await Item.updateMany({ category: oldName }, { category: name });

    ok(res, category);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (checkId(res, req.params.id) !== true) return;
    const category = await Category.findById(req.params.id);
    if (!category) return fail(res, 404, "الفئة غير موجودة");

    const itemsCount = await Item.countDocuments({ category: category.name });
    if (itemsCount > 0)
      return fail(res, 400, "لا يمكن حذف الفئة لأنها تحتوي على أصناف", {
        itemsCount,
      });

    await category.deleteOne();
    ok(res, null, { message: "تم حذف الفئة بنجاح" });
  } catch (err) {
    next(err);
  }
});

export default router;
