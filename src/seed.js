import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import User from "./models/User.js";
import Category from "./models/Category.js";
import Supplier from "./models/Supplier.js";
import Item from "./models/Item.js";
import Move from "./models/Move.js";
import Setting from "./models/Setting.js";

const force = process.argv.includes("--force");
const round = (n) => Math.round(n * 1000) / 1000;

await connectDB(process.env.MONGODB_URI);

const hasData =
  (await User.estimatedDocumentCount()) > 0 ||
  (await Item.estimatedDocumentCount()) > 0;
if (hasData && !force) {
  console.error(
    "قاعدة البيانات تحتوي على بيانات بالفعل. استخدم --force للمسح وإعادة الزرع.",
  );
  await mongoose.disconnect();
  process.exit(1);
}
if (force) {
  await Promise.all(
    [User, Category, Supplier, Item, Move, Setting].map((M) =>
      M.deleteMany({}),
    ),
  );
}

const email = process.env.ADMIN_EMAIL || "admin@makhzany.local";
const password = process.env.ADMIN_PASSWORD || "admin123";
await User.create({
  name: "المدير",
  email,
  passwordHash: await bcrypt.hash(password, 10),
  role: "admin",
});

const categories = ["مواد غذائية", "منظفات", "أدوات مكتبية"];
const suppliers = ["شركة النيل", "مؤسسة الأمل"];
await Category.insertMany(categories.map((name) => ({ name })));
await Supplier.insertMany(suppliers.map((name) => ({ name })));

const items = [
  {
    name: "أرز مصري 1 كجم",
    category: categories[0],
    supplier: suppliers[0],
    unit: "كيس",
    quantity: 120,
    minStock: 30,
    costPrice: 28,
    sellPrice: 34,
  },
  {
    name: "سكر 1 كجم",
    category: categories[0],
    supplier: suppliers[0],
    unit: "كيس",
    quantity: 8,
    minStock: 25,
    costPrice: 30,
    sellPrice: 36,
  },
  {
    name: "زيت دوار الشمس 1 لتر",
    category: categories[0],
    supplier: suppliers[0],
    unit: "زجاجة",
    quantity: 60,
    minStock: 20,
    costPrice: 62,
    sellPrice: 74,
    expiry: new Date(Date.now() + 20 * 864e5),
  },
  {
    name: "سائل غسيل أطباق",
    category: categories[1],
    supplier: suppliers[1],
    unit: "زجاجة",
    quantity: 45,
    minStock: 15,
    costPrice: 22,
    sellPrice: 29,
    location: "رف",
    shelfNumber: 3,
  },
  {
    name: "مسحوق غسيل 3 كجم",
    category: categories[1],
    supplier: suppliers[1],
    unit: "علبة",
    quantity: 0,
    minStock: 10,
    costPrice: 95,
    sellPrice: 115,
  },
  {
    name: "دفتر 100 ورقة",
    category: categories[2],
    supplier: suppliers[1],
    unit: "قطعة",
    quantity: 200,
    minStock: 50,
    costPrice: 12,
    sellPrice: 18,
  },
  {
    name: "قلم حبر جاف",
    category: categories[2],
    supplier: suppliers[1],
    unit: "قطعة",
    quantity: 500,
    minStock: 100,
    costPrice: 3,
    sellPrice: 5,
  },
];

for (const [i, data] of items.entries()) {
  const sku = `ITM-SEED-${String(i + 1).padStart(3, "0")}`;
  const item = await Item.create({ sku, ...data });
  if (item.quantity > 0) {
    const total = round(item.quantity * item.costPrice);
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
          lineTotal: total,
        },
      ],
      subtotal: total,
      total,
      note: "رصيد افتتاحي عند إضافة الصنف",
    });
  }
}

await Setting.findOneAndUpdate(
  { key: "main" },
  { $setOnInsert: { key: "main" } },
  { upsert: true, setDefaultsOnInsert: true },
);

console.log(
  `تم الزرع: ${items.length} أصناف، ${categories.length} فئات، ${suppliers.length} موردين`,
);
console.log(`حساب المدير: ${email} / ${password}`);
await mongoose.disconnect();
