# Đổi phông chữ đang có thành nét vẽ JSON để đùn khối 3D. Cần: pip install fonttools brotli
import json, unicodedata
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
base = "AĂÂBCDĐEÊFGHIJKLMNOÔƠPQRSTUƯVWXYZ"
marks = ["", "\u0300", "\u0301", "\u0303", "\u0309", "\u0323"]
chars = {unicodedata.normalize("NFC", b + m) for b in base for m in marks}
chars = {c for c in chars if len(c) == 1}
chars |= {c.lower() for c in chars} | set("0123456789 .,!?:;'\"-+&%/()#@*=…–“”’$€₫×")
for name, stem, wght in [("dam", "BeVietnamPro-{}-700", None), ("sang", "Playfair-{}", 700), ("mem", "DancingScript-{}", 700)]:
    out = {}; em = asc = None
    for part in ("latin", "vietnamese"):
        f = TTFont(f"assets/fonts/{stem.format(part)}.woff2")
        if "fvar" in f and wght: f = instantiateVariableFont(f, {"wght": wght})
        em = f["head"].unitsPerEm; asc = f["OS/2"].sCapHeight or int(em * .7); cmap = f.getBestCmap(); gs = f.getGlyphSet()
        for ch in chars:
            if ch in out or ord(ch) not in cmap: continue
            g = gs[cmap[ord(ch)]]; pen = SVGPathPen(gs, ntos=lambda v: str(round(v))); g.draw(pen)
            out[ch] = [round(g.width), pen.getCommands()]
    miss = sorted(c for c in chars if c not in out)
    json.dump({"em": em, "cap": asc, "glyphs": out}, open(f"assets/type3d/{name}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print(name, len(out), "thiếu", "".join(miss))
