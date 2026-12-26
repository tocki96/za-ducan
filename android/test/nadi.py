"""Iz uiautomator XML-a (stdin) ispiše sredinu elementa s tim tekstom: "x y". Prvo traži točan tekst, onda dio teksta."""
import re, sys, xml.etree.ElementTree as ET
want = sys.argv[1].lower()
nodes = [n for n in ET.fromstring(sys.stdin.read()).iter("node")]
def label(n): return (n.get("text") or n.get("content-desc") or "").strip().lower()
hits = [n for n in nodes if label(n) == want] or [n for n in nodes if want in label(n)]
for n in hits:
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
    if x2 > x1 and y2 > y1:
        print((x1 + x2) // 2, (y1 + y2) // 2); sys.exit(0)
sys.exit(1)
