// تحويل أسماء الحقول القديمة إلى الأسماء الموحدة الحالية.
// يُستخدم في استعادة النسخ الاحتياطية القديمة وفي سكربت الترحيل (migrate.js).
export const FIELD_RENAMES = {
  items: { numOfShelf: "shelfNumber" },
  moves: { party: "counterparty" },
};

// حقول لم تعد مخزّنة (تُحسب وقت الطلب)
export const REMOVED_FIELDS = { categories: ["numOfItems"] };

const renameKeys = (doc, map) => {
  const out = { ...doc };
  for (const [from, to] of Object.entries(map)) {
    if (from in out) {
      if (!(to in out)) out[to] = out[from];
      delete out[from];
    }
  }
  return out;
};

export function upgradeBackup(data) {
  if (!data || typeof data !== "object") return data;
  const upgraded = { ...data };
  for (const [collection, map] of Object.entries(FIELD_RENAMES)) {
    if (Array.isArray(data[collection]))
      upgraded[collection] = data[collection].map((d) => renameKeys(d, map));
  }
  for (const [collection, fields] of Object.entries(REMOVED_FIELDS)) {
    if (Array.isArray(upgraded[collection]))
      upgraded[collection] = upgraded[collection].map((d) => {
        const copy = { ...d };
        for (const f of fields) delete copy[f];
        return copy;
      });
  }
  return upgraded;
}
