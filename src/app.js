import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./swagger.js";
import { connectDB } from "./config/db.js";
import itemsRouter from "./routes/items.routes.js";
import movesRouter from "./routes/moves.routes.js";
import reportsRouter from "./routes/reports.routes.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import categoriesRouter from "./routes/categories.routes.js";
import dataRouter from "./routes/data.routes.js";
import settingsRouter from "./routes/settings.routes.js";
import suppliersRouter from "./routes/suppliers.routes.js";
import authRouter from "./routes/auth.routes.js";
import { requireAuth, requireAdmin } from "./middleware/auth.js";

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);
app.use(
  cors({
    origin:
      process.env.CORS_ORIGIN === "*" || !process.env.CORS_ORIGIN
        ? true
        : process.env.CORS_ORIGIN.split(","),
  }),
);
app.use(morgan("dev"));

const jsonParser = express.json({ limit: "1mb" });
app.use((req, res, next) =>
  req.path === "/api/data/restore" ? next() : jsonParser(req, res, next),
);

const swaggerUiOptions = {
  customCssUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui.min.css",
  customJs: [
    "https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-bundle.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-standalone-preset.min.js",
  ],
};

app.get("/api-docs.json", (req, res) => res.json(swaggerSpec));
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, swaggerUiOptions),
);
const DB_STATES = ["disconnected", "connected", "connecting", "disconnecting"];
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    db: DB_STATES[mongoose.connection.readyState] || "unknown",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", async (req, res, next) => {
  try {
    await connectDB(process.env.MONGODB_URI);
    next();
  } catch (err) {
    next(err);
  }
});
app.use("/api/auth", authRouter);
app.use("/api/items", requireAuth, itemsRouter);
app.use("/api/moves", requireAuth, movesRouter);
app.use("/api/reports", requireAuth, reportsRouter);
app.use("/api/categories", requireAuth, categoriesRouter);
app.use("/api/settings", requireAuth, settingsRouter);
app.use("/api/suppliers", requireAuth, suppliersRouter);
app.use("/api/data", requireAuth, requireAdmin, dataRouter);
app.use(notFound);
app.use(errorHandler);

export default app;
