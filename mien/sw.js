/* Chạy được khi mất mạng. Luôn hỏi bản mới trước, mất mạng mới dùng bản đã lưu. */
const NAME = "mien-v2";
const FILES = ["./index.html", "./app.js", "./kit.js", "./cloud.js", "./queue.js", "./make.js", "./mien.css", "./fonts.css", "./manifest.webmanifest", "./icon-180.png", "./icon-512.png",
  "../editor/media.js", "../editor/analysis.js", "../editor/story.js", "../editor/people.js", "../editor/scenes.js", "../editor/plan.js", "../editor/music.js", "../editor/genres.js", "../editor/ramp.js", "../editor/text.js", "../editor/cuts.js", "../editor/beats.js", "../editor/color.js", "../editor/layers.js", "../editor/glcolor.js", "../editor/loudness.js", "../editor/tv.js", "../editor/yuv.js", "../editor/sfx.js", "../editor/musicmap.js", "../editor/gemini.js", "../editor/library.js", "../editor/ui.js",
  "../vendor/mediabunny.min.js", "../vendor/mediabunny-aac.min.js", "../assets/fonts/BeVietnamPro-vietnamese-400.woff2", "../assets/fonts/BeVietnamPro-latin-400.woff2", "../assets/fonts/BeVietnamPro-vietnamese-600.woff2", "../assets/fonts/BeVietnamPro-latin-600.woff2", "../assets/fonts/Cormorant-vietnamese.woff2", "../assets/fonts/Cormorant-latin.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith("mien-") && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME);
    try { const fresh = await fetch(r, { cache: "no-cache" }); if (fresh.ok && fresh.status === 200) await c.put(r, fresh.clone()); return fresh; }
    catch (err) { const old = await c.match(r, { ignoreSearch: true }) || r.mode === "navigate" && await c.match("./index.html"); if (old) return old; throw err; }
  })());
});
