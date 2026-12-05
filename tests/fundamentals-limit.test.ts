import { test } from "node:test";
import assert from "node:assert/strict";
import { limitStatements, statementsCsv } from "../src/lib/fundamentals-limit";
import type { Fundamentals } from "../src/lib/data/types";

const vals = (n: number) => Array.from({ length: n }, (_, i) => ({ period: `P${i}`, value: i }));
const part = () => ({ annual: [{ key: "revenue", values: vals(5) }], quarterly: [{ key: "revenue", values: vals(20) }] });
const f = { currency: "EGP", source: "mock", asOf: "2026-12-01", income: part(), balance: part(), cashflow: part() } as unknown as Fundamentals;

test("limitStatements keeps the newest years", () => {
  const l = limitStatements(f, 2);
  assert.deepEqual(l.income.annual[0]!.values.map((v) => v.period), ["P3", "P4"]);
  assert.equal(l.balance.quarterly[0]!.values.length, 8);
  assert.equal(f.income.annual[0]!.values.length, 5, "input untouched");
});

test("statementsCsv starts with a BOM and escapes commas", () => {
  const names = { income: "الدخل", balance: "الميزانية", cashflow: "التدفقات", annual: "سنوي", quarterly: "ربعي" };
  const csv = statementsCsv(f, () => "Revenue, total", names);
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.includes('"Revenue, total",0,1,2,3,4'));
  assert.ok(csv.endsWith("mock · 2026-12-01"));
});
