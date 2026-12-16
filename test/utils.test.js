import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toCsv } from "../src/utils/csv.js";
import { generateBarcode, generateSKU } from "../src/utils/generateItemCodes.js";
import { swaggerSpec } from "../src/swagger.js";

test("csv round-trip keeps Arabic, commas and quotes", () => {
  const rows = [["الاسم", "ملاحظة"], ['صنف "خاص"', "a,b"]];
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
});

test("csv export neutralises spreadsheet formulas", () => {
  assert.ok(toCsv([["=SUM(A1)"]]).includes("'=SUM(A1)"));
});

test("generated barcode is EAN-13 with a valid check digit", () => {
  const code = generateBarcode();
  assert.match(code, /^\d{13}$/);
  const sum = [...code.slice(0, 12)].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0);
  assert.equal((10 - (sum % 10)) % 10, Number(code[12]));
});

test("generated SKU has the ITM- prefix", () => {
  assert.match(generateSKU(), /^ITM-\d+-\d{4}$/);
});

test("swagger documents the live routes", () => {
  for (const path of ["/api/items", "/api/moves", "/api/auth/login", "/api/reports/summary", "/api/categories", "/api/suppliers", "/api/data/backup"]) {
    assert.ok(swaggerSpec.paths[path], `missing ${path}`);
  }
});

test("backup from the old field names is upgraded to the unified names", async () => {
  const { upgradeBackup } = await import("../src/utils/legacy.js");
  const out = upgradeBackup({
    items: [{ name: "a", numOfShelf: 3 }],
    moves: [{ party: "شركة النيل" }],
    categories: [{ name: "c", numOfItems: 4 }],
  });
  assert.deepEqual(out.items[0], { name: "a", shelfNumber: 3 });
  assert.deepEqual(out.moves[0], { counterparty: "شركة النيل" });
  assert.deepEqual(out.categories[0], { name: "c" });
});
