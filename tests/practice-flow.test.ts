import test from "node:test";
import assert from "node:assert/strict";
import { afterPreview, previewIds, rememberPreview, reviewIds, sessionRows } from "../src/lib/practice-flow.ts";

const rows = ["correct", "new", "wrong", "revealed"].map((status, i) => ({ id: String(i), status }));

test("guest handoff skips only the preview and never leaves an empty chapter", () => {
  assert.deepEqual(afterPreview(rows, ["0", "2"]), [rows[1], rows[3]]);
  assert.deepEqual(afterPreview(rows, rows.map(r => r.id)), rows);
  assert.deepEqual(afterPreview(rows, []), rows);
});

test("handoff is scoped to the same chapter, expires, and tolerates blocked storage", () => {
  let raw = "";
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  try {
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
      setItem(_: string, v: string) { raw = v; }, getItem() { return raw; }
    } });
    rememberPreview("jee/Physics", ["2"]);
    assert.deepEqual(previewIds("neet/Physics"), []);
    assert.deepEqual(previewIds("jee/Physics"), ["2"]);
    raw = JSON.stringify({ ...JSON.parse(raw), at: Date.now() - 3600001 });
    assert.deepEqual(previewIds("jee/Physics"), []);
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get() { throw Error("blocked"); } });
    rememberPreview("jee/Physics", ["2"]);
    assert.deepEqual(previewIds("jee/Physics"), []);
  } finally {
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});

test("a direct practice session retains the question being explained", () => {
  const visible = sessionRows(rows, "new");
  assert.deepEqual(visible, [rows[1], rows[3]]);
  const updated = rows.map(r => r.id === "1" ? { ...r, status: "correct" } : r);
  assert.deepEqual(sessionRows(rows, "new"), visible);
  assert.deepEqual(sessionRows(updated, "new"), [rows[3]]);
  assert.deepEqual(sessionRows(rows, "wrong"), [rows[2]]);
  assert.deepEqual(sessionRows(rows, "unsolved"), rows.slice(1));
});

test("review includes mistakes and reveals only", () => {
  assert.deepEqual(reviewIds({
    a: { isCorrect: true, revealed: false }, b: { isCorrect: false, revealed: false },
    c: { isCorrect: false, revealed: true },
  }), ["b", "c"]);
});
