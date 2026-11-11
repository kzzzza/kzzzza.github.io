"use strict";
const { webURL } = require("./core");
// Bounded requests with cancellation; no shell, cookie jar or authenticated requests.
function download(url, { signal, maxBytes = 5 * 1024 * 1024, binary = false } = {}) {
  return new Promise((resolve, reject) => {
    let req, timer, settled = false;
    const finish = (error, value) => { if(settled)return; settled=true; clearTimeout(timer); signal?.removeEventListener("abort", abort); error ? reject(error) : resolve(value); };
    const abort = () => { req?.destroy(); finish(new Error("请求已取消")); };
    const visit = (target, redirects = 0) => {
      if (!webURL(target) || redirects > 5) return finish(new Error("无效地址或重定向次数过多"));
      if (signal?.aborted) return abort();
      req = require(new URL(target).protocol === "https:" ? "https" : "http").get(target, { headers: { "User-Agent": "Amber-RSS-Reader/1.0", Accept: binary ? "image/*" : "application/atom+xml,application/rss+xml,application/xml,text/html;q=0.8", "Accept-Encoding": "identity" } }, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return visit(webURL(res.headers.location, target), redirects + 1); }
        if (res.statusCode !== 200) { res.resume(); return finish(new Error("HTTP " + res.statusCode)); }
        const chunks = []; let size = 0;
        res.on("data", chunk => { size += chunk.length; if(size > maxBytes) { req.destroy(); finish(new Error("响应超过大小限制")); } else chunks.push(chunk); });
        res.on("error", e => finish(e));
        res.on("end", () => {
          const buffer = Buffer.concat(chunks);
          const type = res.headers["content-type"] || "";
          const charset = /charset=["']?([^;\s"']+)/i.exec(type)?.[1] || (/encoding=["']([^"']+)/i.exec(buffer.subarray(0,200).toString())?.[1]) || "utf-8";
          try { finish(null, { data: binary ? buffer : new TextDecoder(charset).decode(buffer), url: target, type }); } catch { finish(new Error("无法解码订阅内容")); }
        });
      });
      req.on("error", e => finish(e));
    };
    signal?.addEventListener("abort", abort, { once: true });
    timer = setTimeout(() => { req?.destroy(); finish(new Error("请求超过 15 秒，请稍后重试")); }, 15000);
    visit(url);
  });
}
module.exports = { download };
