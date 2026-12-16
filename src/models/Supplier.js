import mongoose from "mongoose";

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "اسم المورد مطلوب"],
      trim: true,
      unique: true,
      minlength: [2, "اسم المورد يجب ألا يقل عن حرفين"],
      maxlength: [100, "اسم المورد يجب ألا يتجاوز 100 حرف"],
    }
  },
  { timestamps: true }
);

export default mongoose.model("Supplier", supplierSchema);
