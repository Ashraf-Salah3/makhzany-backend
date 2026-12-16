import { Router } from "express";
import mongoose from "mongoose";
import Item from "../models/Item.js";
import Move, { REASONS } from "../models/Move.js";
import Setting from "../models/Setting.js";
import { runInTransaction } from "../utils/transaction.js";
import { HttpError, fail } from "../utils/http.js";

const router = Router();

const COST_PRICE_FIELD = "costPrice";
const SELL_PRICE_FIELD = "sellPrice";

const ITEM_FIELDS = "name sku unit category";

const isId = (id) => mongoose.isValidObjectId(id);
const round = (n) => Math.round(n * 1000) / 1000;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function sendError(res, next, err) {
  if (err instanceof HttpError) return fail(res, err.status, err.message);
  if (err.name === "ValidationError") return fail(res, 400, err.message);
  next(err);
}

function parseNumber(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

async function nextInvoiceNumber(session) {
  const settings = await Setting.findOneAndUpdate(
    { key: "main" },
    { $inc: { lastInvoiceNumber: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true, session },
  );
  return `${settings.invoicePrefix ?? "INV-"}${String(settings.lastInvoiceNumber).padStart(4, "0")}`;
}

export async function computeSaleTotals(body, subtotal, session) {
  const discountType = body.discountType === "percent" ? "percent" : "amount";
  const discountValue =
    body.discountValue === undefined || body.discountValue === ""
      ? 0
      : parseNumber(body.discountValue);
  if (discountValue === null) throw new HttpError(400, "قيمة الخصم غير صالحة");
  if (discountType === "percent" && discountValue > 100)
    throw new HttpError(400, "نسبة الخصم لا تزيد عن 100%");

  const discountAmount =
    discountType === "percent"
      ? round((subtotal * discountValue) / 100)
      : round(discountValue);
  if (discountAmount > subtotal)
    throw new HttpError(400, "الخصم أكبر من إجمالي الفاتورة");

  let taxRate;
  if (
    body.taxRate === undefined ||
    body.taxRate === "" ||
    body.taxRate === null
  ) {
    taxRate =
      (await Setting.findOne({ key: "main" }).session(session))?.taxRate ?? 0;
  } else {
    taxRate = parseNumber(body.taxRate);
    if (taxRate === null || taxRate > 100)
      throw new HttpError(400, "نسبة الضريبة غير صالحة");
  }

  const taxable = round(subtotal - discountAmount);
  const taxAmount = round((taxable * taxRate) / 100);
  return {
    discountType,
    discountValue,
    discountAmount,
    taxRate,
    taxAmount,
    total: round(taxable + taxAmount),
  };
}

function validateBody({ type, reason, lines, movedAt }) {
  if (!Object.hasOwn(REASONS, type)) {
    throw new HttpError(
      400,
      "نوع الحركة يجب أن يكون أحد: " + Object.keys(REASONS).join(", "),
    );
  }

  const finalReason = type === "adjust" ? "stocktake" : reason;
  if (!Object.hasOwn(REASONS[type], finalReason)) {
    throw new HttpError(
      400,
      `السبب يجب أن يكون أحد: ${Object.keys(REASONS[type]).join(", ")}`,
    );
  }

  if (!Array.isArray(lines) || lines.length === 0) {
    throw new HttpError(400, "أضف صنفًا واحدًا على الأقل");
  }

  const seen = new Set();
  const parsedLines = lines.map((line, i) => {
    const itemId = line?.itemId;
    const quantity = parseNumber(line?.quantity);

    if (typeof itemId !== "string" || !isId(itemId)) {
      throw new HttpError(400, `السطر ${i + 1}: معرف الصنف غير صالح`);
    }
    if (seen.has(itemId.toLowerCase())) {
      throw new HttpError(400, `السطر ${i + 1}: الصنف مكرر`);
    }
    seen.add(itemId.toLowerCase());

    if (quantity === null || (type !== "adjust" && quantity === 0)) {
      throw new HttpError(400, `السطر ${i + 1}: كمية غير صالحة`);
    }

    let unitPrice;
    if (
      line.unitPrice !== undefined &&
      line.unitPrice !== null &&
      line.unitPrice !== ""
    ) {
      unitPrice = parseNumber(line.unitPrice);
      if (unitPrice === null) {
        throw new HttpError(400, `السطر ${i + 1}: سعر الوحدة غير صالح`);
      }
    }

    return { itemId, quantity, unitPrice };
  });

  const date = movedAt ? new Date(movedAt) : new Date();
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, "التاريخ غير صالح");
  }

  return { type, reason: finalReason, lines: parsedLines, movedAt: date };
}

router.get("/reasons", (req, res) => {
  res.json({ status: "success", data: REASONS });
});

router.get("/", async (req, res, next) => {
  try {
    const { itemId, type, invoiceNumber, search, dateFrom, dateTo } = req.query;
    const filter = {};

    if (itemId) {
      if (!isId(itemId)) throw new HttpError(400, "معرف الصنف غير صالح");
      filter["lines.item"] = itemId;
    }
    if (typeof type === "string" && Object.hasOwn(REASONS, type)) {
      filter.type = type;
    }

    if (typeof invoiceNumber === "string" && invoiceNumber.trim()) {
      filter.invoiceNumber = new RegExp(escapeRegex(invoiceNumber.trim()), "i");
    }

    if (typeof search === "string" && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      const itemIds = await Item.find({
        $or: [{ name: rx }, { sku: rx }],
      }).distinct("_id");
      filter.$or = [
        { invoiceNumber: rx },
        { counterparty: rx },
        { "lines.item": { $in: itemIds } },
      ];
    }

    if (dateFrom || dateTo) {
      filter.movedAt = {};
      if (dateFrom) {
        const from = new Date(`${dateFrom}T00:00:00`);
        if (Number.isNaN(from.getTime()))
          throw new HttpError(400, "التاريخ غير صالح");
        filter.movedAt.$gte = from;
      }
      if (dateTo) {
        const to = new Date(`${dateTo}T23:59:59.999`);
        if (Number.isNaN(to.getTime()))
          throw new HttpError(400, "التاريخ غير صالح");
        filter.movedAt.$lte = to;
      }
    }

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 500, 1),
      2000,
    );

    const moves = await Move.find(filter)
      .populate("lines.item", ITEM_FIELDS)
      .sort({ movedAt: -1, createdAt: -1 })
      .limit(limit);

    res.json({ status: "success", results: moves.length, data: moves });
  } catch (err) {
    sendError(res, next, err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const body = req.body || {};
    const { type, reason, lines, movedAt } = validateBody(body);
    const isStocktake = type === "adjust";

    const moveId = await runInTransaction(async (session) => {
      const moveLines = [];

      for (const line of lines) {
        const item = await Item.findById(line.itemId).session(session);
        if (!item) throw new HttpError(404, `الصنف غير موجود: ${line.itemId}`);

        const previousQuantity = item.quantity;
        let newQuantity;

        if (type === "in") {
          newQuantity = round(previousQuantity + line.quantity);
        } else if (type === "out") {
          if (line.quantity > previousQuantity) {
            throw new HttpError(
              400,
              `الكمية غير كافية للصنف "${item.name}". المتاح: ${previousQuantity}، المطلوب: ${line.quantity}`,
            );
          }
          newQuantity = round(previousQuantity - line.quantity);
        } else {
          newQuantity = line.quantity;
        }

        const priceField =
          type === "out" && reason === "sale" ? SELL_PRICE_FIELD : COST_PRICE_FIELD;
        const unitPrice = isStocktake
          ? (item.get(COST_PRICE_FIELD) ?? 0)
          : (line.unitPrice ?? item.get(priceField) ?? 0);

        const difference = round(newQuantity - previousQuantity);
        const lineTotal = round(
          (isStocktake ? difference : line.quantity) * unitPrice,
        );

        item.quantity = newQuantity;

        if (type === "in" && reason === "purchase" && line.unitPrice > 0) {
          item.set(COST_PRICE_FIELD, line.unitPrice);
        }

        await item.save({ session });

        moveLines.push({
          item: item._id,
          quantity: line.quantity,
          previousQuantity,
          newQuantity,
          difference,
          unitPrice,
          lineTotal,
        });
      }

      const subtotal = round(
        moveLines.reduce((sum, l) => sum + l.lineTotal, 0),
      );
      const isSale = type === "out" && reason === "sale";
      const sale = isSale
        ? await computeSaleTotals(body, subtotal, session)
        : null;

      let invoiceNumber = isStocktake
        ? ""
        : String(body.invoiceNumber ?? "").trim();
      if (isSale && !invoiceNumber)
        invoiceNumber = await nextInvoiceNumber(session);

      const [move] = await Move.create(
        [
          {
            type,
            reason,
            invoiceNumber,
            counterparty: isStocktake ? "" : String(body.counterparty ?? ""),
            lines: moveLines,
            subtotal,
            ...(sale ?? {}),
            total: sale ? sale.total : subtotal,
            note: String(body.note ?? ""),
            movedAt,
          },
        ],
        { session },
      );

      return move._id;
    });

    const move = await Move.findById(moveId).populate(
      "lines.item",
      ITEM_FIELDS,
    );
    res.status(201).json({ status: "success", data: move });
  } catch (err) {
    sendError(res, next, err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    if (!isId(req.params.id)) throw new HttpError(400, "معرف الحركة غير صالح");
    const move = await Move.findById(req.params.id).populate(
      "lines.item",
      ITEM_FIELDS,
    );
    if (!move) throw new HttpError(404, "الحركة غير موجودة");
    res.json({ status: "success", data: move });
  } catch (err) {
    sendError(res, next, err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!isId(req.params.id)) throw new HttpError(400, "معرف الحركة غير صالح");

    await runInTransaction(async (session) => {
      const move = await Move.findById(req.params.id).session(session);
      if (!move) throw new HttpError(404, "الحركة غير موجودة");

      const updates = [];
      for (const line of move.lines) {
        const item = await Item.findById(line.item).session(session);
        if (!item) continue;

        const restored = round(item.quantity - line.difference);
        if (restored < 0) {
          throw new HttpError(
            400,
            `لا يمكن حذف الحركة: رصيد "${item.name}" سيصبح بالسالب`,
          );
        }
        updates.push({ item, restored });
      }

      for (const { item, restored } of updates) {
        item.quantity = restored;
        await item.save({ session });
      }

      await move.deleteOne({ session });
    });

    res.json({ status: "success", data: null });
  } catch (err) {
    sendError(res, next, err);
  }
});

export default router;
