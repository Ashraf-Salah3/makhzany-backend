import mongoose from "mongoose";

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "main", unique: true, immutable: true },
    warehouseName: { type: String, default: "المخزن الرئيسي", trim: true },
    currency: { type: String, default: "ج.م", trim: true },
    defaultMinStock: { type: Number, default: 5, min: 0 },
    lowStockAlert: { type: Boolean, default: true },
    allowNegativeStock: { type: Boolean, default: false },
    defaultUnit: { type: String, default: "pcs", trim: true },

    taxRate: { type: Number, default: 0, min: 0, max: 100 },
    taxNumber: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    invoicePrefix: { type: String, default: "INV-", trim: true, maxlength: 10 },

    lastInvoiceNumber: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

export default mongoose.model("Setting", settingSchema);
