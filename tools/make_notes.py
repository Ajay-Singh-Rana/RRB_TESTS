#!/usr/bin/env python3
"""Convert a simple text file into notes/<testId>.json (flashcards shown before a test).
Usage: python3 tools/make_notes.py notes-src/fa-2.txt fa-2
Format:
  # Deck title
  ## Card title | Optional tag
  - point
  - point
  > Optional exam tip
"""
import sys, json, os
src, tid = sys.argv[1], sys.argv[2]
deck = {"title": "Revision notes", "cards": []}
cur = None
for raw in open(src, encoding="utf-8"):
    line = raw.rstrip("\n").strip()
    if not line: continue
    if line.startswith("## "):
        t, _, tag = line[3:].partition("|")
        cur = {"title": t.strip(), "tag": tag.strip(), "points": [], "tip": ""}
        deck["cards"].append(cur)
    elif line.startswith("# "): deck["title"] = line[2:].strip()
    elif line.startswith("- ") and cur: cur["points"].append(line[2:].strip())
    elif line.startswith("> ") and cur: cur["tip"] = line[2:].strip()
    else: sys.exit("Cannot parse line: " + line)
for c in deck["cards"]:
    if not c["points"]: sys.exit("Card without points: " + c["title"])
os.makedirs(os.path.join(os.path.dirname(__file__), "..", "notes"), exist_ok=True)
out = os.path.join(os.path.dirname(__file__), "..", "notes", tid + ".json")
json.dump(deck, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("Wrote %s with %d cards" % (out, len(deck["cards"])))
