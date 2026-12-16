import test from "node:test";
import assert from "node:assert/strict";
import { computeSaleTotals } from "../src/routes/moves.routes.js";
import { REASONS } from "../src/models/Move.js";

test("sale totals: percent discount then tax", async () => {
  const t = await computeSaleTotals(
    { discountType: "percent", discountValue: 10, taxRate: 14 },
    200,
    null,
  );
  assert.equal(t.discountAmount, 20);
  assert.equal(t.taxAmount, 25.2);
  assert.equal(t.total, 205.2);
});

test("sale totals: discount cannot exceed subtotal", async () => {
  await assert.rejects(
    computeSaleTotals({ discountType: "amount", discountValue: 300, taxRate: 0 }, 200, null),
    /الخصم أكبر/,
  );
});

test("every move type has at least one reason", () => {
  for (const [type, reasons] of Object.entries(REASONS))
    assert.ok(Object.keys(reasons).length > 0, type);
});
