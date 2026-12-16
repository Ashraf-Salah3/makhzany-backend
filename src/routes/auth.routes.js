import { Router } from "express";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import User from "../models/User.js";
import { requireAuth, requireAdmin, signToken } from "../middleware/auth.js";
import { fail } from "../utils/http.js";

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "fail", message: "محاولات كثيرة، حاول بعد قليل" },
});

function validateCredentials({ name, email, password }, { needName }) {
  if (needName && (typeof name !== "string" || name.trim().length < 2))
    return "الاسم مطلوب (حرفين على الأقل)";
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email.trim()))
    return "البريد الإلكتروني غير صالح";
  if (typeof password !== "string" || password.length < 6)
    return "كلمة المرور يجب ألا تقل عن 6 أحرف";
  return null;
}

router.get("/status", async (req, res, next) => {
  try {
    res.json({
      status: "success",
      data: { hasUsers: (await User.estimatedDocumentCount()) > 0 },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/setup", loginLimiter, async (req, res, next) => {
  try {
    if ((await User.estimatedDocumentCount()) > 0)
      return fail(res, 403, "تم إعداد النظام بالفعل");
    const error = validateCredentials(req.body || {}, { needName: true });
    if (error) return fail(res, 400, error);

    const { name, email, password } = req.body;
    const user = await User.create({
      name: name.trim(),
      email: email.trim(),
      passwordHash: await bcrypt.hash(password, 10),
      role: "admin",
    });
    res
      .status(201)
      .json({ status: "success", data: { token: signToken(user), user } });
  } catch (err) {
    next(err);
  }
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string")
      return fail(res, 400, "البريد وكلمة المرور مطلوبان");

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+passwordHash");
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) return fail(res, 401, "البريد أو كلمة المرور غير صحيحة");

    res.json({ status: "success", data: { token: signToken(user), user } });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ status: "success", data: req.user });
});

router.put("/password", requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== "string" || newPassword.length < 6)
      return fail(res, 400, "كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف");

    const user = await User.findById(req.user._id).select("+passwordHash");
    if (
      !(await bcrypt.compare(String(currentPassword ?? ""), user.passwordHash))
    )
      return fail(res, 400, "كلمة المرور الحالية غير صحيحة");

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();
    res.json({ status: "success", message: "تم تغيير كلمة المرور" });
  } catch (err) {
    next(err);
  }
});

router.get("/users", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: 1 });
    res.json({ status: "success", results: users.length, data: users });
  } catch (err) {
    next(err);
  }
});

router.post("/users", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const error = validateCredentials(req.body || {}, { needName: true });
    if (error) return fail(res, 400, error);

    const { name, email, password, role } = req.body;
    const user = await User.create({
      name: name.trim(),
      email: email.trim(),
      passwordHash: await bcrypt.hash(password, 10),
      role: role === "admin" ? "admin" : "staff",
    });
    res.status(201).json({ status: "success", data: user });
  } catch (err) {
    next(err);
  }
});

router.delete(
  "/users/:id",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id))
        return fail(res, 400, "معرف المستخدم غير صالح");
      if (String(req.user._id) === req.params.id)
        return fail(res, 400, "لا يمكنك حذف حسابك الحالي");
      const user = await User.findByIdAndDelete(req.params.id);
      if (!user) return fail(res, 404, "المستخدم غير موجود");
      res.json({ status: "success", data: null });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
