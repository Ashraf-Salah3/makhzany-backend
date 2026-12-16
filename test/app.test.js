import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import app from "../src/app.js";

test("health endpoint responds", async () => {
  const server = app.listen(0);
  await once(server, "listening");
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, "ok");

    const docs = await fetch(`http://127.0.0.1:${port}/api-docs.json`);
    assert.equal(docs.status, 200);
  } finally {
    server.close();
  }
});
