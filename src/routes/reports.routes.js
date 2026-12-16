import { Router } from "express";
import Item from "../models/Item.js";
import Move from "../models/Move.js";

const router = Router();

const DAY = 24 * 60 * 60 * 1000;
const TIMEZONE = process.env.APP_TIMEZONE || "Africa/Cairo";
const ITEM_FIELDS = "name sku unit category";

const suggestedOrder = (item) =>
  Math.max(Math.ceil(item.minStock * 2 - item.quantity), 1);

router.get("/summary", async (req, res, next) => {
  try {
    const now = new Date();
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 1), 90);
    const since = new Date(now.getTime() - (days - 1) * DAY);
    since.setHours(0, 0, 0, 0);
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const [items, recentMoves, todayMoves, series] = await Promise.all([
      Item.find().lean(),
      Move.find()
        .populate("lines.item", ITEM_FIELDS)
        .sort({ movedAt: -1, createdAt: -1 })
        .limit(15),
      Move.countDocuments({ movedAt: { $gte: startOfToday } }),
      Move.aggregate([
        { $match: { movedAt: { $gte: since }, type: { $in: ["in", "out"] } } },
        { $unwind: "$lines" },
        {
          $group: {
            _id: {
              day: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$movedAt",
                  timezone: TIMEZONE,
                },
              },
              type: "$type",
            },
            units: { $sum: "$lines.quantity" },
          },
        },
      ]),
    ]);

    const totalItems = items.length;
    const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);
    const totalCostValue = items.reduce(
      (sum, i) => sum + i.quantity * i.costPrice,
      0,
    );
    const totalSellValue = items.reduce(
      (sum, i) => sum + i.quantity * i.sellPrice,
      0,
    );

    const lowStockItems = items
      .filter((i) => i.quantity <= i.minStock)
      .map((i) => ({ ...i, suggestedOrder: suggestedOrder(i) }))
      .sort((a, b) => a.quantity - b.quantity);
    const outOfStockCount = items.filter((i) => i.quantity <= 0).length;
    const limit = now.getTime() + 30 * DAY;
    const expiringItems = items
      .filter(
        (i) =>
          i.expiry && i.quantity > 0 && new Date(i.expiry).getTime() <= limit,
      )
      .sort((a, b) => new Date(a.expiry) - new Date(b.expiry));

    const categoryMap = new Map();
    for (const item of items) {
      const cat = item.category || "general";
      const current = categoryMap.get(cat) || {
        category: cat,
        itemsCount: 0,
        totalUnits: 0,
        costValue: 0,
      };
      current.itemsCount += 1;
      current.totalUnits += item.quantity;
      current.costValue += item.quantity * item.costPrice;
      categoryMap.set(cat, current);
    }
    const byKey = new Map(
      series.map((s) => [`${s._id.day}|${s._id.type}`, s.units]),
    );
    const movesByDay = Array.from({ length: days }, (_, idx) => {
      const d = new Date(since.getTime() + idx * DAY);
      const day = new Intl.DateTimeFormat("en-CA", {
        timeZone: TIMEZONE,
      }).format(d);
      return {
        day,
        in: byKey.get(`${day}|in`) || 0,
        out: byKey.get(`${day}|out`) || 0,
      };
    });

    res.json({
      status: "success",
      data: {
        totalItems,
        totalUnits,
        totalCostValue,
        totalSellValue,
        lowStockCount: lowStockItems.length,
        outOfStockCount,
        todayMoves,
        lowStockItems,
        expiringItems,
        byCategory: Array.from(categoryMap.values()).sort(
          (a, b) => b.costValue - a.costValue,
        ),
        movesByDay,
        recentMoves,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
