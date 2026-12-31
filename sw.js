/* 電波がなくても使えるようにするしくみ。アプリやお話を直したら VERSION を上げる */
const VERSION = "2026-12-31a";
const CACHE = "ondoku-" + VERSION;
const AUDIO = "ondoku-audio";   // 音声は版が変わっても消さない（一度聞いたチャプターを保存）
const SHELL = ["./", "index.html", "style.css", "app.js", "manifest.webmanifest",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "stories/index.json", "stories/einstein/story.json", "stories/einstein/icon.png",
  "stories/edo/story.json", "stories/edo/icon.png",
  "stories/hidden/story.json", "stories/hidden/icon.png",
  "stories/630days/story.json", "stories/630days/icon.png",
  "stories/wolf/story.json", "stories/wolf/icon.png",
  "stories/oz/story.json", "stories/oz/icon.png",
  "stories/mirror/story.json", "stories/mirror/icon.png",
  "stories/cookies/story.json", "stories/cookies/icon.png",
  "stories/hokusai/story.json", "stories/hokusai/icon.png",
  "stories/mozart/story.json", "stories/mozart/icon.png",
  "stories/nightingale/story.json", "stories/nightingale/icon.png",
  "stories/school/story.json", "stories/school/icon.png",
  "stories/roommate/story.json", "stories/roommate/icon.png",
  "stories/interview1/story.json", "stories/interview2/story.json", "stories/interview3/story.json", "stories/interview4/story.json",
  "stories/TFL01-sc01_plants/story.json", "stories/TFL01-ss01_rice/story.json",
  "stories/TFL01-sc02_moon/story.json", "stories/TFL01-sc03_digestion/story.json", "stories/TFL01-ss02_sakoku/story.json", "stories/TFL01-ss03_industry/story.json",
  "stories/TFL01-sc04_water/story.json", "stories/TFL01-sc05_fossils/story.json", "stories/TFL01-sc06_foodchain/story.json", "stories/TFL01-ss04_climate/story.json", "stories/TFL01-ss05_nara/story.json", "stories/TFL01-ss06_taxes/story.json",
  "stories/TFL01-mt01_percent/story.json", "stories/TFL01-mt02_proportion/story.json", "stories/TFL01-mt03_average/story.json", "stories/TFL01-mt04_pi/story.json",
  "stories/TFL02-mt01_mathsymbols/story.json", "stories/TFL02-mt02_algebra/story.json",
  "stories/TFL02-sc01_cells/story.json", "stories/TFL02-sc02_volcanoes/story.json", "stories/TFL02-sc03_warming/story.json", "stories/TFL02-ss01_zones/story.json", "stories/TFL02-ss02_industrial/story.json", "stories/TFL02-ss03_supply/story.json",
  "stories/TFL02-sc04_circuits/story.json", "stories/TFL02-sc05_heredity/story.json", "stories/TFL02-sc06_atoms/story.json", "stories/TFL02-ss04_timezones/story.json", "stories/TFL02-ss05_exploration/story.json", "stories/TFL02-ss06_powers/story.json", "stories/TFL02-mt03_pythagoras/story.json", "stories/TFL02-mt04_probability/story.json",
  "stories/TFL03-00_tips/guide.json", "stories/TFL03-sc01_birds/story.json", "stories/TFL03-dl01_library/story.json", "stories/TFL03-dl02_fieldtrip/story.json"];

self.addEventListener("install", (e) => {
  // ブラウザやGitHub Pagesの一時保存（最大10分）に残った古いファイルを使わないよう、必ずサーバーから取り直す
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((k) => k.startsWith("ondoku-") && k !== CACHE && k !== AUDIO)
    .map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "skip") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (/\/audio\/[^/]+\.(mp3|m4a|aac|wav|ogg)$/i.test(url.pathname)) {
      if (url.searchParams.has("net")) {
        // まだ保存していない音声：ふつうにネットから再生し、裏でファイル全体を保存する
        // （ネットの応答と保存した応答を1つの再生でまぜると、Chromeで止まるため分ける）
        const clean = url.origin + url.pathname;
        e.waitUntil(caches.open(AUDIO).then((c) => c.match(clean).then((hit) => hit || fetch(clean)
          .then((res) => { if (res.ok && res.status === 200) return c.put(clean, res); }))).catch(() => {}));
        return;
      }
      e.respondWith(audioResponse(e, url.href, req.headers.get("range")));
    } else if (/\/stories\/index\.json$/.test(url.pathname)) {
      // お話の一覧：ネットにあれば新しいものを使い、保存し直す（電波がなければ保存したもの）
      // （一覧だけアップロードが遅れても、VERSION を上げ直さずに新しい一覧が出るように）
      e.respondWith(fetch(req, { cache: "no-store" }).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("stories/index.json", copy)); }
        return res.ok ? res : caches.match(req, { ignoreSearch: true }).then((hit) => hit || res);
      }).catch(() => caches.match(req, { ignoreSearch: true })));
    } else {
      // 自分のファイル：保存したものを使う（新しい版は VERSION を上げて届ける）
      e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
    }
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    // 文字（フォント）：保存したものを使い、裏で新しくする
    e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});

// 音声：保存したものから返す（途中から再生できるよう Range に答える）
async function audioResponse(e, href, range) {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(href);
  if (!hit) return fetch(e.request);
  if (!range) return hit;
  const buf = await hit.arrayBuffer();
  const size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let start, end;
  if (!m || (m[1] === "" && m[2] === "")) { start = 0; end = size - 1; }
  else if (m[1] === "") { start = Math.max(0, size - Number(m[2])); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start >= size) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}
