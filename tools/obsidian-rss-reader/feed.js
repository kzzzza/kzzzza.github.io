"use strict";
const { webURL, key } = require("./core");
function parseXML(text) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("不支持包含外部实体的 XML");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("订阅 XML 格式有误");
  return doc;
}
const children = (node, name) => [...node.children].filter(n => n.localName === name);
const child = (node, name) => children(node, name)[0];
const text = (node, name) => child(node, name)?.textContent?.trim() || "";
function plain(html) { const t = document.createElement("template"); t.innerHTML = html; return t.content.textContent.trim(); }
function atomContent(node) {
  if (!node) return "";
  return node.getAttribute("type") === "xhtml" ? [...node.children].map(n => n.outerHTML).join("") : node.getAttribute("type") === "html" ? node.textContent : escapeHTML(node.textContent);
}
function escapeHTML(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
function parseFeed(source, feed) {
  const doc = parseXML(source); const root = doc.documentElement;
  const atom = root.localName === "feed";
  const channel = atom ? root : child(root,"channel");
  if (!channel || (!atom && !["rss","RDF"].includes(root.localName))) throw new Error("地址未返回 RSS 或 Atom 订阅");
  const entries = atom ? children(root,"entry") : root.localName === "RDF" ? children(root,"item") : children(channel,"item");
  const articles = entries.slice(0,500).map(item => {
    const link = atom ? children(item,"link").find(n => !n.getAttribute("rel") || n.getAttribute("rel") === "alternate")?.getAttribute("href") : text(item,"link");
    const url = webURL(link, item.baseURI?.startsWith("http") ? item.baseURI : feed.url);
    const title = plain(text(item,"title")) || "未命名文章";
    const id = text(item, atom ? "id" : "guid") || url || title + text(item, "pubDate");
    const rawDate = text(item,"published") || text(item,"updated") || text(item,"pubDate") || text(item,"date");
    const time = Date.parse(rawDate);
    const body = atom ? atomContent(child(item,"content")) || atomContent(child(item,"summary")) : text(item,"encoded") || text(item,"description");
    return { key: key(feed.id, url || id), feed: feed.id, title, url, date: Number.isFinite(time) ? new Date(time).toISOString() : "", author: text(item,"creator") || (atom ? text(child(item,"author") || item,"name") : text(item,"author")), html: body.slice(0,50000), excerpt: plain(body).slice(0,220) };
  });
  return { title: plain(text(channel,"title")), articles };
}
function importOPML(source) {
  const doc = parseXML(source);
  if (doc.documentElement.localName !== "opml") throw new Error("请选择 OPML 文件");
  const feeds = [...doc.querySelectorAll("outline[xmlUrl]")].map(n => ({ url: webURL(n.getAttribute("xmlUrl")), title: n.getAttribute("text") || n.getAttribute("title") || "订阅", group: n.getAttribute("category") || n.parentElement?.getAttribute("text") || "" }));
  if (feeds.length > 1000) throw new Error("单次最多导入 1000 个订阅");
  if (feeds.some(f => !f.url)) throw new Error("OPML 中存在无效订阅地址");
  return feeds;
}
// A template is inert. Copy only approved nodes/attributes into a new tree.
function safeArticle(html, base, images = true) {
  const template = document.createElement("template"); template.innerHTML = html;
  const result = document.createElement("div");
  const allowed = new Set("p div span article section h1 h2 h3 h4 h5 h6 strong em b i u s del blockquote pre code ul ol li br hr table thead tbody tr th td a img figure figcaption sup sub".split(" "));
  const drop = new Set("script style iframe object embed form input button textarea select svg math link meta base audio video source template noscript".split(" "));
  const copy = (node, parent) => {
    if(node.nodeType === 3) { parent.appendChild(document.createTextNode(node.textContent)); return; }
    if(node.nodeType !== 1 || drop.has(node.localName)) return;
    if(!allowed.has(node.localName)) { for(const c of node.childNodes)copy(c,parent); return; }
    const el = document.createElement(node.localName);
    if(node.localName === "a") { const href = webURL(node.getAttribute("href") || "", base); if(href)el.setAttribute("href",href); el.setAttribute("rel","noopener noreferrer"); }
    if(node.localName === "img") {
      if(!images) return;
      const src = webURL(node.getAttribute("src") || node.getAttribute("data-src") || "",base); if(!src)return;
      el.setAttribute("src",src); el.setAttribute("alt",(node.getAttribute("alt") || "").slice(0,500)); el.loading="lazy"; el.referrerPolicy="no-referrer";
    }
    if(node.localName === "code")el.className="language-text";
    parent.appendChild(el); for(const c of node.childNodes)copy(c,el);
  };
  for(const n of template.content.childNodes)copy(n,result);
  return result;
}
function fullText(html) {
  const t = document.createElement("template"); t.innerHTML = html;
  const candidate = [...t.content.querySelectorAll("article,main,[role=main]")].sort((a,b)=>b.textContent.length-a.textContent.length)[0];
  if(!candidate || candidate.textContent.trim().length < 200) throw new Error("未找到可提取的正文，请打开原文阅读");
  candidate.querySelectorAll("nav,aside,footer,header,form").forEach(n=>n.remove());
  return candidate.innerHTML;
}
module.exports = { parseFeed, importOPML, safeArticle, fullText };
