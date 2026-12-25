/* Gom Miên Studio thành một thư mục để đưa lên Claude: node tools/mien-artifact.mjs <thư mục đích>. Trang ở gốc, mã giữ nguyên đường dẫn. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
const out = process.argv[2] || "dist-mien", files = [...readFileSync("mien/sw.js", "utf8").matchAll(/"(\.{1,2}\/[^"]+)"/g)].map(m => path.posix.join("mien", m[1])).filter(f => !/index\.html|webmanifest|icon-512/.test(f)), list = [...new Set([...files, "assets/fonts/BeVietnamPro-vietnamese-700.woff2", "assets/fonts/BeVietnamPro-latin-700.woff2"])];
rmSync(out, { recursive: true, force: true });
for (const f of list) { mkdirSync(path.join(out, path.dirname(f)), { recursive: true }); cpSync(f, path.join(out, f)); }
const about = "Miên Studio: nơi quay, dựng, duyệt và theo dõi clip dọc của một tiệm nhỏ. Mỗi ngày giao cảnh cần quay, ghép clip thành video có chữ và nhạc, xem báo cáo của Claude, duyệt bài và giờ đăng qua Buffer, xem số liệu. Giao diện tối, ấm, kiểu kệ gỗ có đèn vàng. Tên khác: lịch nội dung, xưởng dựng clip, bảng duyệt bài.";
const html = readFileSync("mien/index.html", "utf8").replace("<title>Miên Studio</title>", `<title>Miên Studio</title><meta name="claude:search" content="${about}">`).replace(/<link rel="manifest"[^>]*>/, "").replace(/(href|src)="(icon-180\.png|fonts\.css|mien\.css|app\.js)"/g, '$1="mien/$2"');
writeFileSync(path.join(out, "index.html"), html);
console.log(JSON.stringify(["index.html", ...list].map(f => ({ as: f, path: path.resolve(out, f) }))));
