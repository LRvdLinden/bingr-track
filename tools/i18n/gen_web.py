#!/usr/bin/env python3
"""Maakt web/i18n.js uit web_a.py en web_b.py (11 talen). Draaien vanuit de repo-root: python3 tools/i18n/gen_web.py"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from web_a import A
from web_b import B

LANGS = ["en", "nl", "de", "fr", "es", "it", "pt", "tr", "pl", "ar", "zh-Hans"]
NATIVE = {"en": "English", "nl": "Nederlands", "de": "Deutsch", "fr": "Français", "es": "Español", "it": "Italiano", "pt": "Português", "tr": "Türkçe", "pl": "Polski", "ar": "العربية", "zh-Hans": "简体中文"}
M = {**A, **B}

def table(i):
    return {k: v[i] for k, v in M.items()}

out = ['"use strict";',
       "/* Teksten van Bingr Track in 11 talen (en, nl, de, fr, es, it, pt, tr, pl, ar, zh-Hans). GEGENEREERD door tools/i18n/gen_web.py: pas de bron in tools/i18n/web_a.py / web_b.py aan.",
       "   t(\"sleutel\", ...args): {n}/{a} = eerste argument, {b}/{t} = tweede; een object met one/few/many/other kiest het meervoud via Intl.PluralRules. */",
       "(function (root) {",
       "  const LANGS = " + json.dumps(LANGS) + ";",
       "  const NATIVE = " + json.dumps(NATIVE, ensure_ascii=False) + ";",
       "  const RTL = [\"ar\"];",
       "  const tables = {"]
for i, l in enumerate(LANGS):
    out.append("    " + json.dumps(l) + ": " + json.dumps(table(i), ensure_ascii=False, separators=(",", ":")) + ("," if i < len(LANGS) - 1 else ""))
out += ["  };",
"""  /** Zet een taalcode van de browser of schil (nl-NL, zh-CN, ar-EG, ...) om naar een ondersteunde taal; anders null. */
  function resolve(code) {
    const c = String(code || "").replace("_", "-").toLowerCase();
    if (!c) return null;
    if (c.startsWith("zh")) return "zh-Hans";
    const base = c.split("-")[0];
    return LANGS.includes(base) ? base : null;
  }
  let lang = "en";
  const setLang = l => { lang = tables[l] ? l : "en"; };
  const dir = () => RTL.includes(lang) ? "rtl" : "ltr";
  const fill = (s, args) => String(s).replace(/\\{(n|a|b|t)\\}/g, (_, k) => String(args[k === "n" || k === "a" ? 0 : 1] ?? ""));
  const t = (key, ...args) => {
    let v = tables[lang][key] ?? tables.en[key] ?? tables.nl[key];
    if (v === undefined) return key;
    if (typeof v === "object") { let cat = "other"; try { cat = new Intl.PluralRules(lang).select(Number(args[0])); } catch { /* andere */ } v = v[cat] ?? v.other; }
    return fill(v, args);
  };
  const api = {t, setLang, resolve, dir, LANGS, NATIVE, get lang() { return lang; }, tables};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackI18n = api;
})(typeof window !== "undefined" ? window : globalThis);
"""]
open(os.path.join(os.path.dirname(__file__), "..", "..", "web", "i18n.js"), "w", encoding="utf-8").write("\n".join(out))
print("web/i18n.js:", len(M), "sleutels,", len(LANGS), "talen")
