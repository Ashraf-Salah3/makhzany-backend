import express, { Router } from "express";
import Setting from "../models/Setting.js";
import Supplier from "../models/Supplier.js";
import Category from "../models/Category.js";
import Item from "../models/Item.js";
import Move from "../models/Move.js";
import { parseCsv, toCsv } from "../utils/csv.js";
import { runInTransaction } from "../utils/transaction.js";
import { upgradeBackup } from "../utils/legacy.js";

const router = Router();

const models = {
  settings: Setting,
  categories: Category,
  suppliers: Supplier,
  items: Item,
  moves: Move,
};

const HEADER = [
  "الاسم",
  "الكود",
  "الفئة",
  "الوحدة",
  "سعر الشراء",
  "سعر البيع",
  "الكمية",
  "الحد الأدنى",
];
const BOM = "\uFEFF";

const num = (v, fallback) => {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0)
    throw new Error(`قيمة رقمية غير صالحة: ${v}`);
  return n;
};

router.get("/backup", async (req, res, next) => {
  try {
    const backup = { version: 1, createdAt: new Date() };
    for (const [name, Model] of Object.entries(models))
      backup[name] = await Model.find().lean();
    res.attachment(`backup-${new Date().toISOString().slice(0, 10)}.json`);
    res.type("json").send(JSON.stringify(backup, null, 2));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/restore",
  express.json({ limit: "20mb" }),
  async (req, res, next) => {
    const data = upgradeBackup(req.body);
    if (
      data?.version !== 1 ||
      !Object.keys(models).every((k) => Array.isArray(data[k]))
    )
      return res
        .status(400)
        .json({ status: "fail", message: "ملف النسخة الاحتياطية غير صالح" });

    try {
      for (const [name, Model] of Object.entries(models)) {
        for (const doc of data[name]) {
          const invalid = new Model(doc).validateSync();
          if (invalid)
            return res
              .status(400)
              .json({ status: "fail", message: `${name}: ${invalid.message}` });
        }
      }

      await runInTransaction(async (session) => {
        for (const [name, Model] of Object.entries(models)) {
          await Model.deleteMany({}, { session });
          if (data[name].length)
            await Model.insertMany(data[name], { session });
        }
      });
      res.json({ status: "success", message: "تمت استعادة البيانات" });
    } catch (err) {
      if (
        err.name === "ValidationError" ||
        err.name === "MongoBulkWriteError" ||
        err.code === 11000
      )
        return res.status(400).json({ status: "fail", message: err.message });
      next(err);
    }
  },
);

router.get("/items.csv", async (req, res, next) => {
  try {
    const items = await Item.find().sort({ name: 1 }).lean();
    const csv = toCsv([
      HEADER,
      ...items.map((i) => [
        i.name,
        i.sku,
        i.category,
        i.unit,
        i.costPrice,
        i.sellPrice,
        i.quantity,
        i.minStock,
      ]),
    ]);
    res.attachment("items.csv");

    res
      .type("text/csv; charset=utf-8")
      .send(csv.startsWith(BOM) ? csv : BOM + csv);
  } catch (err) {
    next(err);
  }
});
router.post(
  "/items/import",
  express.text({ type: "text/csv", limit: "5mb" }),
  async (req, res, next) => {
    if (typeof req.body !== "string" || !req.body.trim())
      return res.status(400).json({
        status: "fail",
        message: "أرسل ملف CSV (Content-Type: text/csv)",
      });
    try {
      const text = req.body.replace(/^\uFEFF/, "");
      const [, ...rows] = parseCsv(text);
      const settings = await Setting.findOne({ key: "main" });
      const knownCategories = new Set(
        (await Category.find({}, "name").lean()).map((c) => c.name),
      );

      let added = 0;
      const errors = [];

      for (const [i, row] of rows.entries()) {
        const cells = (row ?? []).map((v) => String(v ?? "").trim());
        if (cells.every((c) => c === "")) continue;

        const [name, sku, categoryName, unit, costPrice, sellPrice, quantity, minStock] = cells;
        try {
          if (!name || !sku) throw new Error("الاسم والكود مطلوبان");
          const category = categoryName || "general";
          if (category.length < 2 || category.length > 50)
            throw new Error("اسم الفئة يجب أن يكون بين 2 و50 حرفًا");

          const payload = {
            name,
            sku,
            category,
            unit: unit || settings?.defaultUnit || "pcs",
            costPrice: num(costPrice, 0),
            sellPrice: num(sellPrice, 0),
            quantity: num(quantity, 0),
            minStock: num(minStock, settings?.defaultMinStock ?? 5),
          };

          if (!knownCategories.has(category)) {
            await Category.updateOne(
              { name: category },
              { $setOnInsert: { name: category } },
              { upsert: true },
            );
            knownCategories.add(category);
          }

          await Item.create(payload);
          added++;
        } catch (err) {
          errors.push({
            line: i + 2,
            message: err.code === 11000 ? "الكود موجود بالفعل" : err.message,
          });
        }
      }
      res.json({ status: "success", added, errors });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
