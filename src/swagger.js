const idParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string" },
};
const json = (schema) => ({
  required: true,
  content: {
    "application/json": { schema: { $ref: `#/components/schemas/${schema}` } },
  },
});
const secured = [{ bearerAuth: [] }];
const ok = (description) => ({
  200: { description },
  401: { description: "غير مسجل الدخول" },
});
const nameCrud = (tag, schema) => ({
  list: {
    get: {
      tags: [tag],
      summary: `List ${tag.toLowerCase()}`,
      security: secured,
      responses: ok("OK"),
    },
    post: {
      tags: [tag],
      summary: `Create (${tag})`,
      security: secured,
      requestBody: json(schema),
      responses: {
        201: { description: "Created" },
        409: { description: "Already exists" },
      },
    },
  },
  one: {
    put: {
      tags: [tag],
      summary: `Rename (${tag})`,
      security: secured,
      parameters: [idParam],
      requestBody: json(schema),
      responses: ok("Updated"),
    },
    delete: {
      tags: [tag],
      summary: `Delete (${tag})`,
      security: secured,
      parameters: [idParam],
      responses: {
        200: { description: "Deleted" },
        400: { description: "Still used by items" },
      },
    },
  },
});
const categories = nameCrud("Categories", "NameInput");
const suppliers = nameCrud("Suppliers", "NameInput");

export const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "Makhzany Inventory API",
    version: "2.0.0",
    description:
      "REST API لنظام مخزني. كل المسارات (ما عدا /api/health و /api/auth/status|setup|login) تتطلب JWT: اضغط Authorize وأدخل التوكن.",
  },
  servers: [{ url: "/", description: "Current server (Local / Vercel)" }],
  tags: [
    "Health",
    "Auth",
    "Items",
    "Moves",
    "Categories",
    "Suppliers",
    "Settings",
    "Reports",
    "Data",
  ].map((name) => ({ name })),
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      NameInput: {
        type: "object",
        required: ["name"],
        properties: { name: { type: "string", example: "إلكترونيات" } },
      },
      LoginInput: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", example: "admin@makhzany.local" },
          password: { type: "string", example: "admin123" },
        },
      },
      SetupInput: {
        type: "object",
        required: ["name", "email", "password"],
        properties: {
          name: { type: "string" },
          email: { type: "string" },
          password: { type: "string", minLength: 6 },
        },
      },
      UserInput: {
        type: "object",
        required: ["name", "email", "password"],
        properties: {
          name: { type: "string" },
          email: { type: "string" },
          password: { type: "string", minLength: 6 },
          role: { type: "string", enum: ["admin", "staff"] },
        },
      },
      PasswordInput: {
        type: "object",
        required: ["currentPassword", "newPassword"],
        properties: {
          currentPassword: { type: "string" },
          newPassword: { type: "string", minLength: 6 },
        },
      },
      ItemInput: {
        type: "object",
        required: ["name"],
        properties: {
          sku: {
            type: "string",
            example: "ITM-1004",
            description: "يتولد تلقائيًا لو فاضي",
          },
          barcode: {
            type: "string",
            example: "6221000000059",
            description: "يتولد تلقائيًا لو فاضي",
          },
          name: { type: "string", example: "شاشة Dell 24 بوصة" },
          category: { type: "string", example: "إلكترونيات" },
          unit: { type: "string", example: "قطعة" },
          quantity: {
            type: "number",
            example: 10,
            description:
              "رصيد افتتاحي عند الإنشاء فقط (بيتسجل كحركة). التعديل عن طريق الحركات.",
          },
          minStock: { type: "number", example: 3 },
          costPrice: { type: "number", example: 4500 },
          sellPrice: { type: "number", example: 5300 },
          supplier: { type: "string", example: "شركة النيل للتوريدات" },
          location: { type: "string", example: "رف" },
          shelfNumber: { type: "number", example: 3 },
          expiry: { type: "string", format: "date-time", nullable: true },
          notes: { type: "string", example: "ضمان سنة" },
        },
      },
      MoveInput: {
        type: "object",
        required: ["type", "lines"],
        properties: {
          type: {
            type: "string",
            enum: ["in", "out", "adjust"],
            example: "in",
          },
          reason: {
            type: "string",
            example: "purchase",
            description:
              "GET /api/moves/reasons لمعرفة الأسباب المسموحة لكل نوع (الجرد = stocktake تلقائيًا)",
          },
          invoiceNumber: {
            type: "string",
            example: "PO-102",
            description:
              "في البيع: لو فاضي يتولد تلقائيًا (INV-0001...). في الشراء: رقم فاتورة المورد (مرجع)",
          },
          discountType: {
            type: "string",
            enum: ["amount", "percent"],
            description: "للبيع فقط",
          },
          discountValue: {
            type: "number",
            example: 10,
            description: "للبيع فقط: مبلغ أو نسبة حسب discountType",
          },
          taxRate: {
            type: "number",
            example: 14,
            description:
              "للبيع فقط: نسبة الضريبة %، لو مش مبعوتة تُؤخذ من الإعدادات",
          },
          counterparty: { type: "string", example: "شركة النيل" },
          movedAt: { type: "string", format: "date-time" },
          note: { type: "string" },
          lines: {
            type: "array",
            items: {
              type: "object",
              required: ["itemId", "quantity"],
              properties: {
                itemId: { type: "string", example: "6744c1a2b3d4e5f6a7b8c9d0" },
                quantity: {
                  type: "number",
                  example: 5,
                  description: "في الجرد = الكمية الفعلية على الرف",
                },
                unitPrice: { type: "number", example: 4500 },
              },
            },
          },
        },
      },
      SettingInput: {
        type: "object",
        properties: {
          warehouseName: { type: "string", example: "المخزن الرئيسي" },
          currency: { type: "string", example: "ج.م" },
          defaultMinStock: { type: "number", example: 5 },
          lowStockAlert: { type: "boolean", example: true },
          allowNegativeStock: { type: "boolean", example: false },
          defaultUnit: { type: "string", example: "قطعة" },
          taxRate: {
            type: "number",
            example: 14,
            description: "نسبة الضريبة الافتراضية للفواتير %",
          },
          taxNumber: { type: "string" },
          phone: { type: "string" },
          address: { type: "string" },
          invoicePrefix: { type: "string", example: "INV-" },
        },
      },
    },
  },
  paths: {
    "/api/health": {
      get: {
        tags: ["Health"],
        summary: "Check API status",
        responses: { 200: { description: "Server is healthy" } },
      },
    },

    "/api/auth/status": {
      get: {
        tags: ["Auth"],
        summary: "هل النظام اتجهز؟ (hasUsers)",
        responses: { 200: { description: "OK" } },
      },
    },
    "/api/auth/setup": {
      post: {
        tags: ["Auth"],
        summary: "إنشاء حساب المدير الأول (مرة واحدة فقط)",
        requestBody: json("SetupInput"),
        responses: {
          201: { description: "Admin created + token" },
          403: { description: "System already set up" },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "تسجيل الدخول",
        requestBody: json("LoginInput"),
        responses: {
          200: { description: "token + user" },
          401: { description: "Invalid credentials" },
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "المستخدم الحالي",
        security: secured,
        responses: ok("Current user"),
      },
    },
    "/api/auth/password": {
      put: {
        tags: ["Auth"],
        summary: "تغيير كلمة المرور",
        security: secured,
        requestBody: json("PasswordInput"),
        responses: ok("Password changed"),
      },
    },
    "/api/auth/users": {
      get: {
        tags: ["Auth"],
        summary: "قائمة المستخدمين (admin)",
        security: secured,
        responses: ok("Users"),
      },
      post: {
        tags: ["Auth"],
        summary: "إضافة مستخدم (admin)",
        security: secured,
        requestBody: json("UserInput"),
        responses: {
          201: { description: "Created" },
          403: { description: "Admin only" },
        },
      },
    },
    "/api/auth/users/{id}": {
      delete: {
        tags: ["Auth"],
        summary: "حذف مستخدم (admin)",
        security: secured,
        parameters: [idParam],
        responses: ok("Deleted"),
      },
    },

    "/api/items": {
      get: {
        tags: ["Items"],
        summary: "Get all items",
        security: secured,
        parameters: [
          {
            name: "search",
            in: "query",
            schema: { type: "string" },
            description: "بحث بالاسم أو الكود أو الباركود أو الفئة",
          },
          { name: "category", in: "query", schema: { type: "string" } },
          {
            name: "lowStock",
            in: "query",
            schema: { type: "string", enum: ["true", "false", "out"] },
            description: "true=منخفض، false=متوفر، out=نفذ",
          },
          {
            name: "page",
            in: "query",
            schema: { type: "integer", minimum: 1 },
            description: "رقم الصفحة. بدونه تُرجع كل الأصناف بدون ترقيم",
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 200, default: 10 },
          },
          {
            name: "sort",
            in: "query",
            schema: {
              type: "string",
              enum: ["name", "quantity", "value", "newest"],
              default: "name",
            },
            description: "الترتيب (يعمل مع الترقيم): الاسم، الأقل كمية، الأعلى قيمة، الأحدث",
          },
        ],
        responses: ok("List of items"),
      },
      post: {
        tags: ["Items"],
        summary: "Create a item",
        security: secured,
        requestBody: json("ItemInput"),
        responses: {
          201: { description: "Created" },
          409: { description: "SKU/Barcode exists" },
        },
      },
    },
    "/api/items/{id}": {
      get: {
        tags: ["Items"],
        summary: "Get item by ID",
        security: secured,
        parameters: [idParam],
        responses: {
          200: { description: "item" },
          404: { description: "Not found" },
        },
      },
      put: {
        tags: ["Items"],
        summary: "Update a item (الكمية تتغير بالحركات فقط)",
        security: secured,
        parameters: [idParam],
        requestBody: json("ItemInput"),
        responses: ok("Updated"),
      },
      delete: {
        tags: ["Items"],
        summary: "Delete a item",
        security: secured,
        parameters: [
          idParam,
          {
            name: "cascadeMoves",
            in: "query",
            schema: { type: "string", enum: ["true", "false"] },
          },
        ],
        responses: ok("Deleted"),
      },
    },

    "/api/moves/reasons": {
      get: {
        tags: ["Moves"],
        summary: "أسباب الحركات لكل نوع",
        security: secured,
        responses: ok("Reasons map"),
      },
    },
    "/api/moves": {
      get: {
        tags: ["Moves"],
        summary: "Get stock movements",
        security: secured,
        parameters: [
          {
            name: "type",
            in: "query",
            schema: { type: "string", enum: ["in", "out", "adjust"] },
          },
          { name: "itemId", in: "query", schema: { type: "string" } },
          {
            name: "search",
            in: "query",
            schema: { type: "string" },
            description: "اسم/كود صنف أو رقم فاتورة أو مورد/عميل",
          },
          {
            name: "dateFrom",
            in: "query",
            schema: { type: "string", format: "date" },
          },
          {
            name: "dateTo",
            in: "query",
            schema: { type: "string", format: "date" },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 500 },
          },
        ],
        responses: ok("List of moves"),
      },
      post: {
        tags: ["Moves"],
        summary: "Record a stock movement (in / out / adjust)",
        security: secured,
        requestBody: json("MoveInput"),
        responses: {
          201: { description: "Recorded, stock updated" },
          400: { description: "Invalid request or insufficient stock" },
        },
      },
    },
    "/api/moves/{id}": {
      get: {
        tags: ["Moves"],
        summary: "Get one move (للفاتورة)",
        security: secured,
        parameters: [idParam],
        responses: ok("Move"),
      },
      delete: {
        tags: ["Moves"],
        summary: "Delete a move (يعكس أثره على الرصيد)",
        security: secured,
        parameters: [idParam],
        responses: ok("Deleted"),
      },
    },

    "/api/categories": { ...categories.list },
    "/api/categories/{id}": { ...categories.one },
    "/api/suppliers": { ...suppliers.list },
    "/api/suppliers/{id}": { ...suppliers.one },

    "/api/settings": {
      get: {
        tags: ["Settings"],
        summary: "Get warehouse settings",
        security: secured,
        responses: ok("Settings"),
      },
      put: {
        tags: ["Settings"],
        summary: "Update warehouse settings",
        security: secured,
        requestBody: json("SettingInput"),
        responses: ok("Updated"),
      },
    },

    "/api/reports/summary": {
      get: {
        tags: ["Reports"],
        summary: "ملخص المخزون للوحة التحكم",
        security: secured,
        parameters: [
          {
            name: "days",
            in: "query",
            schema: { type: "integer", default: 14 },
          },
        ],
        responses: ok(
          "Totals, low stock, expiring, by category, moves per day, recent moves",
        ),
      },
    },

    "/api/data/backup": {
      get: {
        tags: ["Data"],
        summary: "نسخة احتياطية JSON (admin)",
        security: secured,
        responses: ok("Backup file"),
      },
    },
    "/api/data/restore": {
      post: {
        tags: ["Data"],
        summary: "استعادة نسخة احتياطية - تستبدل كل البيانات (admin)",
        security: secured,
        responses: ok("Restored"),
      },
    },
    "/api/data/items.csv": {
      get: {
        tags: ["Data"],
        summary: "تصدير الأصناف CSV (admin)",
        security: secured,
        responses: ok("CSV file"),
      },
    },
    "/api/data/items/import": {
      post: {
        tags: ["Data"],
        summary: "استيراد أصناف من CSV (admin، Content-Type: text/csv)",
        security: secured,
        responses: ok("{added, errors[]}"),
      },
    },
  },
};
