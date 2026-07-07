#!/usr/bin/env python3
"""Build phd_viewer.html: read scratchpad/viewer_template.html, inject all data/*.csv
plus data/tracking.json (personal ratings/outreach-status store), write to project root.
Re-run after editing any CSV, tracking.json, or the template."""
import json, glob, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
TEMPLATE = os.path.join(ROOT, "scripts", "viewer_template.html")
TRACKING = os.path.join(DATA_DIR, "tracking.json")

embedded = {}
for p in sorted(glob.glob(os.path.join(DATA_DIR, "*.csv"))):
    with open(p, encoding="utf-8") as f:
        embedded[os.path.basename(p)] = f.read()

tracking = "{}"
if os.path.exists(TRACKING):
    with open(TRACKING, encoding="utf-8") as f:
        tracking = f.read().strip() or "{}"
    json.loads(tracking)  # validate before embedding

data_js = (
    "const EMBEDDED = " + json.dumps(embedded, ensure_ascii=False) + ";\n"
    "const TRACKING = " + tracking + ";"
)

with open(TEMPLATE, encoding="utf-8") as f:
    html = f.read()
out = html.replace("__DATA__", data_js)

dest = os.path.join(ROOT, "phd_viewer.html")
with open(dest, "w", encoding="utf-8") as f:
    f.write(out)
print("wrote", dest, os.path.getsize(dest), "bytes; datasets:", list(embedded.keys()),
      "; tracking entries:", len(json.loads(tracking)))
