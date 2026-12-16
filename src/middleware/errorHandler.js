export function notFound(req, res, next) {
  res.status(404).json({
    status: "fail",
    message: `المسار غير موجود: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, next) {
  console.error(err);

  if (err.type === "entity.too.large") {
    return res
      .status(413)
      .json({ status: "fail", message: "حجم الطلب أكبر من المسموح" });
  }

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ status: "fail", message: "JSON غير صالح" });
  }

  if (err.name === "CastError") {
    return res.status(400).json({
      status: "fail",
      message: `قيمة غير صالحة لحقل ${err.path}: ${err.value}`,
    });
  }

  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      status: "fail",
      message: messages.join(", "),
    });
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {}).join(", ");
    return res.status(409).json({
      status: "fail",
      message: `الحقل ${fields} موجود بالفعل`,
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  res.status(statusCode).json({
    status: statusCode >= 500 ? "error" : "fail",
    message: err.message || "حدث خطأ غير متوقع",
  });
}
