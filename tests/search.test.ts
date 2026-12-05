import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeArabic, search } from "../src/lib/search";
import { parseScreenerText } from "../src/lib/screener";

test("Arabic normalization folds hamza, taa marbuta, alef maqsura, diacritics", () => {
  assert.equal(normalizeArabic("أرامكو"), normalizeArabic("ارامكو"));
  assert.equal(normalizeArabic("إعمار"), normalizeArabic("اعمار"));
  assert.equal(normalizeArabic("المصرية"), normalizeArabic("المصريه"));
  assert.equal(normalizeArabic("مُصْطَفَى"), normalizeArabic("مصطفي"));
});

test("search finds by ticker, Arabic name variants, and prefers EGX", () => {
  assert.equal(search("COMI")[0]?.symbol, "COMI");
  assert.equal(search("ارامكو")[0]?.symbol, "2222");
  assert.equal(search("أرامكو")[0]?.symbol, "2222");
  assert.ok(search("التجاري الدولي").some((h) => h.symbol === "COMI"));
  assert.ok(search("فوري").some((h) => h.symbol === "FWRY"));
});

test("screener parser: spec example", () => {
  const f = parseScreenerText("بنوك سعودية مكرر ربحيتها أقل من 12 وعائدها فوق 4%");
  assert.deepEqual(f.markets, ["TASI"]);
  assert.deepEqual(f.sectors, ["banks"]);
  assert.equal(f.peMax, 12);
  assert.equal(f.dyMin, 4);
});

test("screener parser: Egyptian dialect and English", () => {
  const eg = parseScreenerText("عايز أسهم مصرية مكررها تحت 8");
  assert.deepEqual(eg.markets, ["EGX"]);
  assert.equal(eg.peMax, 8);
  const en = parseScreenerText("UAE real estate with P/E below 10");
  assert.ok(en.markets?.includes("ADX") && en.markets.includes("DFM"));
  assert.equal(en.peMax, 10);
  assert.deepEqual(parseScreenerText("مصرف قطري عائده فوق 5").markets, ["QSE"]);
  assert.deepEqual(parseScreenerText("عقارات إماراتية").markets, ["ADX", "DFM"]);
});
