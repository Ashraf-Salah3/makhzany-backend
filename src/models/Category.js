import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "اسم الفئة مطلوب"],
      trim: true,
      unique: true,
      minlength: [2, "اسم الفئة يجب ألا يقل عن حرفين"],
      maxlength: [50, "اسم الفئة يجب ألا يتجاوز 50 حرفًا"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true },
);

export default mongoose.model("Category", categorySchema);
