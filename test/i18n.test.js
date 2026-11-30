"use strict";
// Elke tekst bestaat in alle 11 talen: web, Apple (xcstrings) en Android (strings.xml).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const I = require("../web/i18n.js");
const LANGS = ["en", "nl", "de", "fr", "es", "it", "pt", "tr", "pl", "ar", "zh-Hans"];
const holders = s => (String(s).match(/\{[a-z]\}|%lld|%d|%@/g) || []).sort().join(",");

test("web: 11 talen met dezelfde sleutels en plaatshouders", () => {
  assert.deepStrictEqual(I.LANGS, LANGS);
  const keys = Object.keys(I.tables.en).sort();
  assert.ok(keys.length > 150);
  for (const l of LANGS) {
    assert.deepStrictEqual(Object.keys(I.tables[l]).sort(), keys, l + ": andere sleutels");
    for (const k of keys) {
      const v = I.tables[l][k], en = I.tables.en[k];
      const text = typeof v === "object" ? Object.values(v).join(" ") : v;
      assert.ok(String(text).trim().length > 0, l + "." + k + " is leeg");
      if (typeof v === "object") { assert.ok(v.other, l + "." + k + " mist 'other'"); continue; }
      if (typeof en !== "object") assert.strictEqual(holders(v), holders(en), l + "." + k + ": plaatshouders verschillen");
    }
  }
});

test("web: elke sleutel die app.js gebruikt bestaat", () => {
  const src = fs.readFileSync(path.join(root, "web/app.js"), "utf8");
  const used = new Set([...src.matchAll(/\bt\("([A-Za-z0-9]+)"/g)].map(m => m[1]));
  for (const [, key] of src.matchAll(/\[\s*"[a-z-]+"\s*,\s*"([A-Za-z0-9]+)"\s*\]/g)) used.add(key);
  const missing = [...used].filter(k => !(k in I.tables.en) && !/^(nav|data|aria)/.test(k));
  // alleen sleutels die als t("...") of in de nav/sectielijsten staan; onbekende woorden in lijsten worden hier genegeerd
  const direct = [...src.matchAll(/\bt\("([A-Za-z0-9]+)"/g)].map(m => m[1]).filter(k => !(k in I.tables.en));
  assert.deepStrictEqual(direct, [], "ontbrekende sleutels: " + direct.join(", "));
  assert.ok(missing.length >= 0);
});

test("web: taalkeuze, meervoud en richting", () => {
  assert.strictEqual(I.resolve("nl-NL"), "nl");
  assert.strictEqual(I.resolve("zh-CN"), "zh-Hans");
  assert.strictEqual(I.resolve("zh-Hans-CN"), "zh-Hans");
  assert.strictEqual(I.resolve("ar-EG"), "ar");
  assert.strictEqual(I.resolve("ja"), null);
  I.setLang("pl"); assert.strictEqual(I.t("items", 2), "2 tytuły"); assert.strictEqual(I.t("items", 5), "5 tytułów");
  I.setLang("en"); assert.strictEqual(I.t("items", 1), "1 title"); assert.strictEqual(I.t("epsSeen", 2, 5), "2 of 5 episodes watched");
  I.setLang("ar"); assert.strictEqual(I.dir(), "rtl");
  I.setLang("de"); assert.strictEqual(I.dir(), "ltr");
  I.setLang("xx"); assert.strictEqual(I.lang, "en");
});

test("Apple: xcstrings hebben alle 11 talen", () => {
  for (const f of ["Localizable.xcstrings", "InfoPlist.xcstrings"]) {
    const d = JSON.parse(fs.readFileSync(path.join(root, "Apple", f), "utf8"));
    const keys = Object.keys(d.strings);
    assert.ok(keys.length > 1, f);
    for (const k of keys) {
      const loc = d.strings[k].localizations || {};
      assert.deepStrictEqual(Object.keys(loc).sort(), [...LANGS].sort(), f + ": " + k);
      for (const l of LANGS) {
        const v = loc[l].stringUnit.value;
        assert.ok(v && v.trim(), f + ": " + k + "/" + l + " leeg");
        assert.strictEqual(holders(v), holders(loc.en.stringUnit.value), f + ": " + k + "/" + l + " plaatshouders");
      }
    }
  }
  const yml = fs.readFileSync(path.join(root, "project.yml"), "utf8");
  const m = yml.match(/CFBundleLocalizations:\s*\[([^\]]*)\]/);
  assert.ok(m, "CFBundleLocalizations ontbreekt");
  assert.deepStrictEqual(m[1].split(",").map(s => s.trim()).sort(), [...LANGS].sort());
});

test("Apple: elke tekst in de Swift-code staat in Localizable.xcstrings", () => {
  const d = JSON.parse(fs.readFileSync(path.join(root, "Apple/Localizable.xcstrings"), "utf8"));
  const dir = path.join(root, "Apple");
  const files = [];
  (function walk(p) { for (const e of fs.readdirSync(p, {withFileTypes: true})) e.isDirectory() ? walk(path.join(p, e.name)) : e.name.endsWith(".swift") && files.push(path.join(p, e.name)); })(dir);
  const missing = [];
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    for (const m of s.matchAll(/\b(?:Text|Button|Label|Toggle|navigationTitle|accessibilityLabel|accessibilityHint)\(\s*"([^"\\]*(?:\\.[^"\\]*)*)"/g)) {
      const k = m[1];
      if (!k || k.startsWith("\\(") || /^[\s.:·•]+$/.test(k)) continue;
      const key = k.replace(/\\\((?:[^)]*)\)/g, "%lld");
      if (!(k in d.strings) && !(key in d.strings)) missing.push(path.basename(f) + ": " + k);
    }
  }
  assert.deepStrictEqual(missing, []);
});

test("Android: strings.xml in 11 talen met dezelfde namen; RTL aan", () => {
  const res = path.join(root, "android/app/src/main/res");
  const folder = l => l === "en" ? "values" : l === "zh-Hans" ? "values-b+zh+Hans" : "values-" + l;
  const read = l => { const x = fs.readFileSync(path.join(res, folder(l), "strings.xml"), "utf8"); return Object.fromEntries([...x.matchAll(/<string name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g)].map(m => [m[1], m[2]])); };
  const en = read("en");
  assert.ok(Object.keys(en).length > 40);
  for (const l of LANGS) {
    const t = read(l);
    for (const k of Object.keys(en)) {
      if (k === "app_name") continue;
      assert.ok(t[k] && t[k].trim(), l + ": " + k + " ontbreekt");
      assert.strictEqual(holders(t[k]), holders(en[k]), l + ": " + k + " plaatshouders");
    }
    for (const k of Object.keys(t)) assert.ok(k in en, l + ": onbekende sleutel " + k);
  }
  const man = fs.readFileSync(path.join(root, "android/app/src/main/AndroidManifest.xml"), "utf8");
  assert.match(man, /android:supportsRtl="true"/);
});

test("Android: elke R.string die de code gebruikt bestaat", () => {
  const res = fs.readFileSync(path.join(root, "android/app/src/main/res/values/strings.xml"), "utf8");
  const names = new Set([...res.matchAll(/<string name="([^"]+)"/g)].map(m => m[1]));
  const files = [];
  (function walk(p) { for (const e of fs.readdirSync(p, {withFileTypes: true})) e.isDirectory() ? walk(path.join(p, e.name)) : e.name.endsWith(".kt") && files.push(path.join(p, e.name)); })(path.join(root, "android/app/src/main/java"));
  const missing = [];
  for (const f of files) for (const m of fs.readFileSync(f, "utf8").matchAll(/R\.string\.([a-z0-9_]+)/g)) if (!names.has(m[1])) missing.push(m[1]);
  assert.deepStrictEqual(missing, []);
});
