"""Ispiše zapis popisa za poveznicu (#p=… ili zaducan://import?p=…), isto kao gumb Pošalji popis u index.html."""
import base64, json, zlib
d = {"n": "Od Ivice", "s": ["Lidl", "Pekara"], "i": [["Mlijeko", 2, 0], ["Kruh", 1, 1], ["Jaja", 1, -1], ["Čokolada", 3, 0]]}
raw = json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode()
c = zlib.compressobj(9, zlib.DEFLATED, -15)
print("z" + base64.urlsafe_b64encode(c.compress(raw) + c.flush()).decode().rstrip("="))
