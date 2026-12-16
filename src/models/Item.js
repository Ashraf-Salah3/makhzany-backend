import mongoose from "mongoose";

const itemSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: [true, "كود الصنف (SKU) مطلوب"],
      unique: true,
      trim: true,
      uppercase: true,
    },

    barcode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },

    name: {
      type: String,
      required: [true, "اسم الصنف مطلوب"],
      trim: true,
    },

    category: {
      type: String,
      default: "general",
      trim: true,
    },
    shelfNumber: {
      type: Number,
      default: null,
    },
    unit: {
      type: String,
      default: "pcs",
      trim: true,
    },

    quantity: {
      type: Number,
      default: 0,
      min: [0, "الكمية لا يمكن أن تكون سالبة"],
    },

    minStock: {
      type: Number,
      default: 0,
      min: [0, "الحد الأدنى لا يمكن أن يكون سالبًا"],
    },

    costPrice: {
      type: Number,
      default: 0,
      min: [0, "سعر الشراء لا يمكن أن يكون سالبًا"],
    },

    sellPrice: {
      type: Number,
      default: 0,
      min: [0, "سعر البيع لا يمكن أن يكون سالبًا"],
    },

    supplier: {
      type: String,
      default: "",
      trim: true,
    },

    location: {
      type: String,
      default: "",
      trim: true,
    },

    expiry: {
      type: Date,
      default: null,
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true },
);

itemSchema.index({ name: "text", sku: "text", category: "text" });

export default mongoose.model("Item", itemSchema);
