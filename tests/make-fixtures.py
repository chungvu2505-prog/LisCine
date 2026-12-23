"""Tạo kịch bản mẫu .docx và .pdf cho bài thử (PDF in bằng Chrome để có chữ tiếng Việt thật)."""
import os, subprocess, sys, zipfile
out, chrome = "tests/fixtures", os.environ.get("CHROMIUM_PATH", "google-chrome")
lines = ["CẢNH 1: NỘI - Quán cà phê - NGÀY", "An lau quầy & nhìn ra cửa.", "CẢNH 2: NGOẠI - Mặt tiền - ĐÊM", "Đèn đường bật sáng."]
esc = lambda s: s.replace("&", "&amp;")
with zipfile.ZipFile(f"{out}/kich-ban.docx", "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="x"><w:body>' + "".join(f"<w:p><w:r><w:t>{esc(l)}</w:t></w:r></w:p>" for l in lines) + "</w:body></w:document>")
html = os.path.abspath(f"{out}/kich-ban.html")
open(html, "w").write('<meta charset="utf-8">' + "".join(f"<p>{esc(l)}</p>" for l in lines))
subprocess.run([chrome, "--headless", "--no-sandbox", "--disable-gpu", f"--print-to-pdf={out}/kich-ban.pdf", "file://" + html], check=True, stderr=subprocess.DEVNULL)
