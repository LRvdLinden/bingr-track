#!/usr/bin/env python3
"""Maakt Apple/Localizable.xcstrings, Apple/InfoPlist.xcstrings en android/app/src/main/res/values*/strings.xml (11 talen) uit tools/i18n/native.py.
Draaien vanuit de repo-root: python3 tools/i18n/gen_native.py"""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..", "..")
sys.path.insert(0, here)
import native as N
from xml.sax.saxutils import escape

def xcs(items, source="nl"):
    strings = {}
    for key, src, k in items:
        loc = {}
        for i, l in enumerate(N.LANGS):
            loc[l] = {"stringUnit": {"state": "translated", "value": N.value(src, k, i, apple=True)}}
        strings[key] = {"localizations": loc}
    return {"sourceLanguage": source, "strings": strings, "version": "1.0"}

for name, items in (("Localizable.xcstrings", N.APPLE), ("InfoPlist.xcstrings", N.INFOPLIST)):
    with open(os.path.join(root, "Apple", name), "w", encoding="utf-8") as f:
        json.dump(xcs(items), f, ensure_ascii=False, indent=2); f.write("\n")

FOLDER = {"en": "values", "zh-Hans": "values-b+zh+Hans"}
def android_str(v):
    v = escape(v).replace("'", "\\'").replace('"', '\\"')
    return v.replace("…", "…")
for i, l in enumerate(N.LANGS):
    d = os.path.join(root, "android", "app", "src", "main", "res", FOLDER.get(l, "values-" + l))
    os.makedirs(d, exist_ok=True)
    lines = ['<?xml version="1.0" encoding="utf-8"?>', "<resources>"]
    for name, src, k in N.ANDROID:
        v = android_str(N.value(src, k, i))
        extra = ' translatable="false"' if name == "app_name" else ""
        if name == "app_name" and l != "en": continue
        lines.append('    <string name="%s"%s>%s</string>' % (name, extra, v))
    lines.append("</resources>")
    open(os.path.join(d, "strings.xml"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
print("native klaar:", len(N.APPLE), "Apple-teksten,", len(N.ANDROID), "Android-teksten,", len(N.LANGS), "talen")
