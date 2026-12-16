import { Router } from "express";
import mongoose from "mongoose";
import Item from "../models/Item.js";
import Move from "../models/Move.js";

const router = Router();
const ALLOWED_FIELDS = [
  "sku",
  "barcode",
  "name",
  "category",
  "shelfNumber",
  "unit",
  "quantity",
  "minStock",
  "costPrice",
  "sellPrice",
  "supplier",
  "location",
  "expiry",
  "notes",
];
const pickFields = (body = {}, omit = []) =>
  Object.fromEntries(
    Object.entries(body).filter(
      ([k]) => ALLOWED_FIELDS.includes(k) && !omit.includes(k),
    ),
  );

import { generateSKU, generateBarcode } from "../utils/generateItemCodes.js";

const generateUniqueCode = async (field, generator) => {
  let code;
  let exists = true;

  while (exists) {
    code = generator();
    exists = await Item.exists({ [field]: code });
  }

  return code;
};

router.get("/", async (req, res, next) => {
  try {
    const { search, category, lowStock } = req.query;

    const filter = {};

    if (category && category !== "all") {
      filter.category = category.trim();
    }

    if (search && search.trim()) {
      const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { name: { $regex: q, $options: "i" } },
        { sku: { $regex: q, $options: "i" } },
        { barcode: { $regex: q, $options: "i" } },
        { category: { $regex: q, $options: "i" } },
      ];
    }

    if (lowStock === "true") {
      filter.$expr = {
        $lte: ["$quantity", "$minStock"],
      };
    }

    if (lowStock === "false") {
      filter.$expr = {
        $gt: ["$quantity", "$minStock"],
      };
    }

    if (lowStock === "out") {
      filter.quantity = { $lte: 0 };
    }
    if (req.query.page === undefined) {
      const items = await Item.find(filter).sort({ createdAt: -1 }).lean();
      return res.json({
        status: "success",
        results: items.length,
        data: items,
      });
    }
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      200,
    );

    const SORTS = {
      name: { name: 1, _id: 1 },
      quantity: { quantity: 1, name: 1, _id: 1 },
      value: { stockValue: -1, name: 1, _id: 1 },
      newest: { createdAt: -1, _id: -1 },
    };
    const sort = SORTS[req.query.sort] || SORTS.name;

    const [result] = await Item.aggregate([
      { $match: filter },
      {
        $addFields: { stockValue: { $multiply: ["$quantity", "$costPrice"] } },
      },
      { $sort: sort },
      {
        $facet: {
          items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          total: [{ $count: "n" }],
        },
      },
    ]).collation({ locale: "ar" });

    const total = result.total[0]?.n ?? 0;

    res.json({
      status: "success",
      results: result.items.length,
      data: result.items,
      meta: {
        page,
        limit,
        total,
        pages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res
        .status(400)
        .json({ status: "fail", message: "معرف الصنف غير صالح" });
    }
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res
        .status(404)
        .json({ status: "fail", message: "الصنف غير موجود" });
    }
    res.json({ status: "success", data: item });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const payload = pickFields(req.body);
    if (typeof payload.sku !== "string" || !payload.sku.trim()) {
      payload.sku = await generateUniqueCode("sku", generateSKU);
    } else {
      payload.sku = payload.sku.trim().toUpperCase();
    }
    if (typeof payload.barcode !== "string" || !payload.barcode.trim()) {
      payload.barcode = await generateUniqueCode("barcode", generateBarcode);
    } else {
      payload.barcode = payload.barcode.trim();
    }
    const duplicate = await Item.findOne({
      $or: [{ sku: payload.sku }, { barcode: payload.barcode }],
    });

    if (duplicate) {
      return res.status(409).json({
        status: "fail",
        message: "الكود أو الباركود موجود بالفعل",
      });
    }

    const item = await Item.create(payload);
    if (item.quantity > 0) {
      await Move.create({
        type: "in",
        reason: "opening_balance",
        lines: [
          {
            item: item._id,
            quantity: item.quantity,
            previousQuantity: 0,
            newQuantity: item.quantity,
            difference: item.quantity,
            unitPrice: item.costPrice,
            lineTotal: Math.round(item.quantity * item.costPrice * 1000) / 1000,
          },
        ],
        total: Math.round(item.quantity * item.costPrice * 1000) / 1000,
        note: "رصيد افتتاحي عند إضافة الصنف",
      });
    }

    res.status(201).json({
      status: "success",
      data: item,
    });
  } catch (err) {
    next(err);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const payload = pickFields(req.body, ["quantity"]);

    if (typeof payload.sku === "string") {
      payload.sku = payload.sku.trim().toUpperCase();
    }

    if (typeof payload.barcode === "string") {
      payload.barcode = payload.barcode.trim();
      if (!payload.barcode) {
        delete payload.barcode;
        payload.$unset = { barcode: 1 };
      }
    }

    const duplicateConditions = [];

    if (payload.sku) {
      duplicateConditions.push({ sku: payload.sku });
    }

    if (payload.barcode) {
      duplicateConditions.push({ barcode: payload.barcode });
    }

    if (duplicateConditions.length) {
      const duplicate = await Item.findOne({
        _id: { $ne: req.params.id },
        $or: duplicateConditions,
      });

      if (duplicate) {
        return res.status(409).json({
          status: "fail",
          message: "الكود أو الباركود موجود بالفعل",
        });
      }
    }

    const { $unset, ...setPayload } = payload;
    const item = await Item.findByIdAndUpdate(
      req.params.id,
      $unset ? { $set: setPayload, $unset } : setPayload,
      {
        new: true,
        runValidators: true,
      },
    );

    if (!item) {
      return res.status(404).json({
        status: "fail",
        message: "الصنف غير موجود",
      });
    }

    res.json({
      status: "success",
      data: item,
    });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await Item.findByIdAndDelete(req.params.id);
    if (!item) {
      return res
        .status(404)
        .json({ status: "fail", message: "الصنف غير موجود" });
    }

    if (req.query.cascadeMoves === "true") {
      await Move.deleteMany({ "lines.item": item._id });
    }

    res.json({ status: "success", data: null });
  } catch (err) {
    next(err);
  }
});

export default router;
