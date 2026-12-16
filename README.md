# Makhzany Backend

REST API لنظام **مخزني** لإدارة المخزون — Node.js + Express + MongoDB (Mongoose).
الفرونت إند: [makhzany](https://github.com/ahrafsalah/makhzany)

## المميزات
- تسجيل دخول بـ JWT (أول حساب = مدير، والباقي يضيفهم المدير) + rate limit على الدخول
- الأصناف (توليد SKU/باركود تلقائي، رصيد افتتاحي يتسجل كحركة)
- الحركات: دخول / خروج / جرد بعدة أصناف في الحركة الواحدة، مع منع الخروج بأكثر من المتاح وإمكانية حذف الحركة (يعكس الرصيد)
- الفئات والموردين (إعادة التسمية بتحدّث الأصناف)
- تقرير لوحة التحكم: قيمة المخزون، النواقص، الصلاحيات القريبة، حركة آخر 14 يوم، حسب الفئة
- نسخة احتياطية/استعادة JSON، تصدير/استيراد CSV (للمدير فقط)
- Swagger على `/api-docs`

## التشغيل المحلي
```bash
npm install
cp .env.example .env      # عدّل MONGODB_URI و JWT_SECRET
npm run seed              # (اختياري) بيانات تجريبية + حساب المدير من ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev
```
بدون seed: أول مرة تفتح الفرونت هيطلب منك إنشاء حساب المدير.

**ملاحظة عن الـ transactions:** الحركات والاستعادة بتستخدم MongoDB transactions لما تكون متاحة (replica set / Atlas).
على MongoDB عادي (standalone) بتشتغل تلقائيًا بدونها مع تحذير في اللوج. للإنتاج استخدم Atlas أو replica set.

### Docker
```bash
docker compose up -d --build
docker compose exec api npm run seed -- --force
```

## النشر على Vercel
المشروع جاهز: `vercel.json` بيوجّه كل الطلبات لـ `api/index.js`. ضيف المتغيرات في Vercel:
`MONGODB_URI` (Atlas)، `JWT_SECRET`، `CORS_ORIGIN` (دومين الفرونت).

## المتغيرات
انظر `.env.example`.

## الـ API (مختصر)
كل المسارات تحت `/api` وتحتاج `Authorization: Bearer <token>` ماعدا `health` و`auth/status|setup|login`.

| المسار | الوصف |
|---|---|
| `POST /auth/setup` · `POST /auth/login` · `GET /auth/me` · `PUT /auth/password` | الدخول والحساب |
| `GET/POST/DELETE /auth/users` | إدارة المستخدمين (admin) |
| `/items` | CRUD الأصناف — `?search=&category=&lowStock=true\|false\|out` |
| `/moves` | `GET` (`?type=&search=&dateFrom=&dateTo=&itemId=`) · `POST` · `DELETE /:id` · `GET /reasons` |
| `/categories` · `/suppliers` | CRUD |
| `/settings` | `GET` · `PUT` |
| `/reports/summary` | بيانات لوحة التحكم |
| `/data/backup` · `/data/restore` · `/data/items.csv` · `/data/items/import` | admin فقط |

التفاصيل الكاملة في Swagger: `/api-docs`.

## ترحيل بيانات قديمة
لو عندك بيانات مسجلة بالأسماء القديمة (`numOfShelf` و`party` و`numOfItems`) شغّل مرة واحدة:
```bash
npm run migrate
```
النسخ الاحتياطية القديمة (JSON) تُحوَّل تلقائيًا عند الاستعادة.

## الاصطلاحات المعتمدة
| المفهوم | الاسم في الكود | في الواجهة |
|---|---|---|
| الصنف | `item` / `/items` | صنف |
| الحركة | `move` / `/moves` | حركة |
| الجهة في الحركة (مورد أو عميل) | `counterparty` | المورد / العميل |
| رقم الرف | `shelfNumber` | رقم الرف |
| عدد الأصناف في فئة أو مورد | `itemsCount` | — |
| ملفات المسارات | `<resource>.routes.js` | — |

## الاختبارات
```bash
npm test
```
