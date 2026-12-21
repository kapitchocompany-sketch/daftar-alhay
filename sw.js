/* دفتر الحي — service worker: كيخلي التطبيق يخدم بلا انترنيت.
   بدّل CACHE ملي تبدل شي ملف من غير index.html. */
var CACHE = "daftar-alhay-v6";
var OCR_CACHE = "daftar-alhay-ocr-v1";
var ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== OCR_CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function fromNetwork(req, ms) {
  return new Promise(function (resolve, reject) {
    var t = setTimeout(function () { reject(new Error("timeout")); }, ms);
    fetch(req).then(function (res) { clearTimeout(t); resolve(res); }, function (err) { clearTimeout(t); reject(err); });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;

  // قارئ البطاقة الوطنية (OCR): كيتحمّل مرة وحدة من الانترنيت، ومن بعد كيخدم بلا بيها
  if (new URL(req.url).hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.open(OCR_CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res && res.ok) c.put(req, res.clone());
          return res;
        });
      });
    }));
    return;
  }
  if (new URL(req.url).origin !== self.location.origin) return;

  // الصفحة: من الانترنيت أولا (باش توصل التحديثات)، وإلا من النسخة المحفوظة
  if (req.mode === "navigate") {
    e.respondWith(fromNetwork(req, 4000).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
      }
      return res;
    })["catch"](function () {
      return caches.match("./index.html").then(function (r) { return r || caches.match("./"); });
    }));
    return;
  }

  // الباقي: من النسخة المحفوظة أولا
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});
