import { test } from "node:test";
import assert from "node:assert/strict";
import { badgeToken, BADGE_TOKENS, initials } from "../src/lib/logos/initials";
import { domainOf, serviceUrls, sniffImage, validKey } from "../src/lib/logos/util";
import { ALL_SECURITIES } from "../src/lib/data/universe";
import { SEED_WEBSITES } from "../src/lib/logos/websites";

const ZWNJ = "‌";

test("initials: two Arabic letters, skipping the article and filler words", () => {
  assert.equal(initials("البنك التجاري الدولي"), `ب${ZWNJ}ت`);
  assert.equal(initials("مجموعة طلعت مصطفى القابضة"), `ط${ZWNJ}م`);
  assert.equal(initials("سوديك"), `س${ZWNJ}و`);
  for (const s of ALL_SECURITIES) {
    const v = initials(s.nameAr).split(ZWNJ);
    assert.equal(v.length, 2, `${s.symbol}: ${s.nameAr}`);
    assert.ok(v.every((c) => /^[؀-ۿ]$/.test(c)), `${s.symbol} → ${v.join("")}`);
  }
});

test("badge colour is stable per symbol and never the up/down colours", () => {
  assert.equal(badgeToken("EGX", "COMI"), badgeToken("EGX", "COMI"));
  const used = new Set(ALL_SECURITIES.map((s) => badgeToken(s.market, s.symbol)));
  for (const u of used) assert.ok(BADGE_TOKENS.includes(u) && u !== ("--up" as never) && u !== ("--down" as never));
  assert.ok(used.size >= 3, "colours should vary across companies");
});

test("validKey blocks path tricks and unknown markets", () => {
  assert.deepEqual(validKey("egx", "comi"), { market: "EGX", symbol: "COMI" });
  assert.deepEqual(validKey("TASI", "2222"), { market: "TASI", symbol: "2222" });
  assert.equal(validKey("EGX", "../x"), null);
  assert.equal(validKey("EGX", ".."), null);
  assert.equal(validKey("NYSE", "AAPL"), null);
  assert.equal(validKey("EGX", "A/B"), null);
});

test("sniffImage checks magic bytes, not names", () => {
  assert.equal(sniffImage(Buffer.from("89504e470d0a1a0a0000000d", "hex")), "png");
  assert.equal(sniffImage(Buffer.from("ffd8ffe000104a4649460001", "hex")), "jpeg");
  assert.equal(sniffImage(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")), "webp");
  assert.equal(sniffImage(Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>')), "svg");
  assert.equal(sniffImage(Buffer.from("GIF89a......")), null);
  assert.equal(sniffImage(Buffer.from("<html><body>hi</body></html>")), null);
});

test("domainOf normalises websites", () => {
  assert.equal(domainOf("https://www.cibeg.com/en/home"), "cibeg.com");
  assert.equal(domainOf("efghldg.com"), "efghldg.com");
  assert.equal(domainOf("not a site"), null);
  assert.equal(domainOf(""), null);
  for (const [k, v] of Object.entries(SEED_WEBSITES)) assert.equal(domainOf(v), v, k);
});

test("seed websites only name listed securities", () => {
  const keys = new Set(ALL_SECURITIES.map((s) => `${s.market}:${s.symbol}`));
  for (const k of Object.keys(SEED_WEBSITES)) assert.ok(keys.has(k), k);
});

test("logo services ask for a 404 instead of a placeholder", () => {
  process.env.LOGO_DEV_TOKEN = "pk_test";
  process.env.BRANDFETCH_CLIENT_ID = "id_test";
  const [a, b] = serviceUrls("cibeg.com");
  assert.match(a!, /^https:\/\/img\.logo\.dev\/cibeg\.com\?token=pk_test.*fallback=404/);
  assert.match(b!, /^https:\/\/cdn\.brandfetch\.io\/cibeg\.com\/.*fallback\/404.*\?c=id_test$/);
  delete process.env.LOGO_DEV_TOKEN; delete process.env.BRANDFETCH_CLIENT_ID;
  assert.deepEqual(serviceUrls("cibeg.com"), []);
});
