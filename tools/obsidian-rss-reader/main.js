"use strict";
const { Plugin, ItemView, Modal, Notice, TFile, setIcon, htmlToMarkdown } = require("obsidian");
const { webURL, key, filename, mergeArticles, exportOPML, inertMarkdown } = (() => { const module = {exports:{}};
"use strict";
const { createHash } = require("crypto");
function webURL(value, base) {
  try { const u = new URL(value, base); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
function key(feed, id) { return createHash("sha256").update(feed + "\n" + id).digest("hex"); }
function filename(title) { return String(title).replace(/[\x00-\x1f<>:"/\\|?*#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100).replace(/[. ]+$/, "") || "未命名文章"; }
function mergeArticles(old, incoming, states, limit = 200) {
  const map = new Map(old.map(a => [a.key, a]));
  for (const a of incoming) map.set(a.key, { ...map.get(a.key), ...a });
  const sorted = [...map.values()].sort((a,b) => (b.date || "").localeCompare(a.date || ""));
  return sorted.filter((a, i) => i < limit || states[a.key]?.star);
}
function xmlEscape(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])); }
function exportOPML(feeds) { return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>RSS subscriptions</title></head><body>' + feeds.map(f => `<outline type="rss" text="${xmlEscape(f.title)}" xmlUrl="${xmlEscape(f.url)}" category="${xmlEscape(f.group || "")}"/>`).join("") + '</body></opml>'; }
// Imported text must never become executable Dataview/Templater content in a saved note.
function inertMarkdown(text) {
  let fenced=false;
  return String(text).replace(/<%/g, "&lt;%").replace(/(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*/g, (_,before,indent) => { fenced=!fenced; return before+indent+(fenced?"```text":"```"); }).replace(/`{1,2}(?:\$=|=)/g, "` ").replace(/\[\[/g,"\\[\\[");
}
module.exports = { webURL, key, filename, mergeArticles, exportOPML, inertMarkdown };

return module.exports; })();
const { parseFeed, importOPML, safeArticle, fullText } = (() => { const module = {exports:{}};
"use strict";
const { webURL, key } = (() => { const module = {exports:{}};
"use strict";
const { createHash } = require("crypto");
function webURL(value, base) {
  try { const u = new URL(value, base); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
function key(feed, id) { return createHash("sha256").update(feed + "\n" + id).digest("hex"); }
function filename(title) { return String(title).replace(/[\x00-\x1f<>:"/\\|?*#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100).replace(/[. ]+$/, "") || "未命名文章"; }
function mergeArticles(old, incoming, states, limit = 200) {
  const map = new Map(old.map(a => [a.key, a]));
  for (const a of incoming) map.set(a.key, { ...map.get(a.key), ...a });
  const sorted = [...map.values()].sort((a,b) => (b.date || "").localeCompare(a.date || ""));
  return sorted.filter((a, i) => i < limit || states[a.key]?.star);
}
function xmlEscape(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])); }
function exportOPML(feeds) { return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>RSS subscriptions</title></head><body>' + feeds.map(f => `<outline type="rss" text="${xmlEscape(f.title)}" xmlUrl="${xmlEscape(f.url)}" category="${xmlEscape(f.group || "")}"/>`).join("") + '</body></opml>'; }
// Imported text must never become executable Dataview/Templater content in a saved note.
function inertMarkdown(text) {
  let fenced=false;
  return String(text).replace(/<%/g, "&lt;%").replace(/(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*/g, (_,before,indent) => { fenced=!fenced; return before+indent+(fenced?"```text":"```"); }).replace(/`{1,2}(?:\$=|=)/g, "` ").replace(/\[\[/g,"\\[\\[");
}
module.exports = { webURL, key, filename, mergeArticles, exportOPML, inertMarkdown };

return module.exports; })();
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

return module.exports; })();
const { download } = (() => { const module = {exports:{}};
"use strict";
const { webURL } = (() => { const module = {exports:{}};
"use strict";
const { createHash } = require("crypto");
function webURL(value, base) {
  try { const u = new URL(value, base); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
function key(feed, id) { return createHash("sha256").update(feed + "\n" + id).digest("hex"); }
function filename(title) { return String(title).replace(/[\x00-\x1f<>:"/\\|?*#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100).replace(/[. ]+$/, "") || "未命名文章"; }
function mergeArticles(old, incoming, states, limit = 200) {
  const map = new Map(old.map(a => [a.key, a]));
  for (const a of incoming) map.set(a.key, { ...map.get(a.key), ...a });
  const sorted = [...map.values()].sort((a,b) => (b.date || "").localeCompare(a.date || ""));
  return sorted.filter((a, i) => i < limit || states[a.key]?.star);
}
function xmlEscape(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])); }
function exportOPML(feeds) { return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>RSS subscriptions</title></head><body>' + feeds.map(f => `<outline type="rss" text="${xmlEscape(f.title)}" xmlUrl="${xmlEscape(f.url)}" category="${xmlEscape(f.group || "")}"/>`).join("") + '</body></opml>'; }
// Imported text must never become executable Dataview/Templater content in a saved note.
function inertMarkdown(text) {
  let fenced=false;
  return String(text).replace(/<%/g, "&lt;%").replace(/(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*/g, (_,before,indent) => { fenced=!fenced; return before+indent+(fenced?"```text":"```"); }).replace(/`{1,2}(?:\$=|=)/g, "` ").replace(/\[\[/g,"\\[\\[");
}
module.exports = { webURL, key, filename, mergeArticles, exportOPML, inertMarkdown };

return module.exports; })();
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

return module.exports; })();
const VIEW = "amber-rss-reader";
function action(parent, icon, label, fn) {
  const b = parent.createEl("button", { cls:"ar-icon", attr:{type:"button", title:label, "aria-label":label} }); setIcon(b,icon);
  b.addEventListener("click",()=>{b.disabled=true;Promise.resolve().then(fn).catch(e=>new Notice(e.message)).finally(()=>b.disabled=false);});return b;
}
function textButton(parent, text, fn) { const b=parent.createEl("button",{text,attr:{type:"button"}});b.onclick=()=>Promise.resolve().then(fn).catch(e=>new Notice(e.message));return b; }
function field(parent,label,value="",type="text") {const row=parent.createEl("label",{cls:"ar-field",text:label});const input=row.createEl("input",{type,value});return input;}
function pickFile(accept,fn){const input=document.createElement("input");input.type="file";input.accept=accept;input.onchange=()=>{const file=input.files?.[0];if(file)Promise.resolve(fn(file)).catch(e=>new Notice(e.message));};input.click();}
class FeedModal extends Modal {
  constructor(plugin, feed) { super(plugin.app); this.plugin=plugin;this.feed=feed; }
  onOpen(){const root=this.contentEl;root.createEl("h2",{text:this.feed?"编辑订阅":"添加订阅"});
    const url=field(root,"RSS / Atom 地址",this.feed?.url||"","url"),title=field(root,"名称（留空自动获取）",this.feed?.title||""),group=field(root,"分组",this.feed?.group||"");
    const buttons=root.createDiv({cls:"ar-modal-actions"});
    textButton(buttons,"保存",async()=>{await this.plugin.upsertFeed({...(this.feed||{}),url:url.value,title:title.value,group:group.value});this.close();});
    textButton(buttons,"取消",()=>this.close());
  }
  onClose(){this.contentEl.empty();}
}
class ManageModal extends Modal {
  constructor(plugin){super(plugin.app);this.plugin=plugin;}
  onOpen(){const root=this.contentEl;root.empty();root.createEl("h2",{text:"管理订阅"});
    const tools=root.createDiv({cls:"ar-toolbar"});action(tools,"plus","添加订阅",()=>new FeedModal(this.plugin).open());
    action(tools,"file-input","导入 OPML",()=>pickFile(".opml,.xml",async file=>{await this.plugin.importFeeds(await file.text());this.onOpen();}));
    action(tools,"file-output","导出 OPML",()=>{const blob=new Blob([exportOPML(this.plugin.data.feeds)],{type:"application/xml"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="rss-subscriptions.opml";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
    const list=root.createDiv({cls:"ar-manage-list"});
    if(!this.plugin.data.feeds.length)list.createEl("p",{text:"还没有订阅，可以粘贴订阅地址或导入 OPML。"});
    for(const f of this.plugin.data.feeds){const row=list.createDiv({cls:"ar-manage-row"});const name=row.createDiv();name.createDiv({text:f.title});name.createEl("small",{text:(f.group?f.group+" · ":"")+f.url});
      action(row,"pencil","编辑订阅",()=>new FeedModal(this.plugin,f).open());
      action(row,"trash-2","删除订阅",()=>{const m=new Modal(this.app);m.contentEl.createEl("p",{text:"删除订阅“"+f.title+"”？缓存和阅读状态会移除，已保存笔记保留。"});textButton(m.contentEl,"确认删除",async()=>{await this.plugin.removeFeed(f.id);m.close();this.onOpen();});textButton(m.contentEl,"取消",()=>m.close());m.open();});
    }
  }
  onClose(){this.contentEl.empty();}
}
class ReaderView extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.filter="unread";this.source="";this.query="";this.selected="";this.mobileArticle=false;}
  getViewType(){return VIEW;} getDisplayText(){return "RSS";} getIcon(){return "rss";}
  async onOpen(){this.contentEl.addClass("ar-reader");this.render();}
  selectedArticle(){return this.plugin.articles.find(a=>a.key===this.selected);}
  render(){
    const root=this.contentEl;root.empty();const shell=root.createDiv({cls:"ar-shell"+(this.mobileArticle?" ar-show-article":"")});
    const sidebar=shell.createDiv({cls:"ar-list-pane"});
    const head=sidebar.createDiv({cls:"ar-heading"});head.createSpan({cls:"ar-brand",text:"/ feeds"});const tools=head.createDiv({cls:"ar-toolbar"});
    action(tools,"refresh-cw",this.plugin.refreshing?"正在刷新":"刷新订阅",()=>this.plugin.refresh());
    action(tools,"plus","添加订阅",()=>new FeedModal(this.plugin).open());action(tools,"settings-2","管理订阅",()=>new ManageModal(this.plugin).open());
    const select=sidebar.createEl("select",{cls:"ar-source",attr:{"aria-label":"筛选订阅源"}});select.createEl("option",{value:"",text:"全部订阅"});
    const groups=[...new Set(this.plugin.data.feeds.map(f=>f.group).filter(Boolean))];
    for(const g of groups)select.createEl("option",{value:"group:"+g,text:"分组 · "+g});
    for(const f of this.plugin.data.feeds)select.createEl("option",{value:f.id,text:f.title});select.value=this.source;
    select.onchange=()=>{this.source=select.value;this.render();};
    const search=sidebar.createEl("input",{cls:"ar-search",attr:{type:"search",placeholder:"搜索文章…","aria-label":"搜索文章"}});search.value=this.query;
    search.oninput=()=>{this.query=search.value;this.renderList(list);};
    const tabs=sidebar.createDiv({cls:"ar-tabs"});for(const [id,label] of [["unread","未读"],["all","全部"],["star","收藏"]]){const b=textButton(tabs,label,()=>{this.filter=id;this.render();});b.toggleClass("is-active",id===this.filter);}
    const status=sidebar.createDiv({cls:"ar-status"});status.textContent=this.plugin.refreshing?"正在更新订阅…":this.plugin.data.feeds.length+" 个订阅 · "+this.plugin.articles.filter(a=>!this.plugin.data.states[a.key]?.read).length+" 篇未读";
    const failures=this.plugin.data.feeds.filter(f=>f.error);if(failures.length){const detail=sidebar.createEl("details",{cls:"ar-errors"});detail.createEl("summary",{text:failures.length+" 个订阅更新失败"});failures.forEach(f=>detail.createEl("p",{text:f.title+" · "+f.error}));}
    const list=sidebar.createDiv({cls:"ar-article-list"});this.renderList(list);
    this.articlePane=shell.createDiv({cls:"ar-article-pane"});this.renderArticle();
  }
  renderList(list){list.empty();const feeds=this.plugin.data.feeds;const visible=this.plugin.articles.filter(a=>{const s=this.plugin.data.states[a.key]||{};const f=feeds.find(f=>f.id===a.feed);return (!this.source||(this.source.startsWith("group:")?f?.group===this.source.slice(6):a.feed===this.source))&&(this.filter!=="unread"||!s.read)&&(this.filter!=="star"||s.star)&&(!this.query||(a.title+" "+a.excerpt+" "+(f?.title||"")+" "+(a.html||"").replace(/<[^>]*>/g," ")).toLowerCase().includes(this.query.toLowerCase()));});
    if(!visible.length){const empty=list.createDiv({cls:"ar-empty"});empty.createEl("p",{text:feeds.length?"这里暂时没有文章":"订阅你喜欢的博客，更新会出现在这里。"});if(!feeds.length)textButton(empty,"添加第一个订阅",()=>new FeedModal(this.plugin).open());}
    for(const a of visible.slice(0,500)){const state=this.plugin.data.states[a.key]||{};const row=textButton(list,"",async()=>{this.selected=a.key;this.mobileArticle=true;await this.plugin.state(a.key,{read:true},false);this.render();});row.className="ar-article-row"+(a.key===this.selected?" is-selected":"")+(!state.read?" is-unread":"");row.createDiv({cls:"ar-row-title",text:(state.star?"★ ":"")+a.title});row.createDiv({cls:"ar-row-meta",text:(feeds.find(f=>f.id===a.feed)?.title||"")+(a.date?" · "+new Date(a.date).toLocaleDateString():"")});row.createDiv({cls:"ar-row-excerpt",text:a.excerpt});}
    if(visible.length>500)list.createDiv({cls:"ar-empty",text:"显示前 500 篇，请搜索或筛选订阅源。"});
  }
  renderArticle(){const pane=this.articlePane;pane.empty();const a=this.selectedArticle();if(!a){pane.createDiv({cls:"ar-welcome",text:"选择一篇文章开始阅读"});return;}
    const toolbar=pane.createDiv({cls:"ar-reader-toolbar"});const back=action(toolbar,"arrow-left","返回文章列表",()=>{this.mobileArticle=false;this.render();});back.addClass("ar-mobile-back");const state=this.plugin.data.states[a.key]||{};
    action(toolbar,state.star?"star-off":"star",state.star?"取消收藏":"收藏文章",()=>this.plugin.state(a.key,{star:!state.star}));
    action(toolbar,state.read?"mail":"mail-open",state.read?"标记未读":"标记已读",()=>this.plugin.state(a.key,{read:!state.read}));
    action(toolbar,"file-down","保存为笔记",()=>this.plugin.saveArticle(a,false));action(toolbar,"image-down","保存笔记并下载图片",()=>this.plugin.saveArticle(a,true));
    if(a.url){action(toolbar,"book-open","尝试提取全文",async()=>{const r=await this.plugin.fetch(a.url);const html=fullText(r.data);const current=this.plugin.articles.find(item=>item.key===a.key);if(!current)throw new Error("文章已移除");current.html=html;current.excerpt=safeArticle(html,a.url,false).textContent.slice(0,220);await this.plugin.persistCache();this.renderArticle();new Notice("已提取正文");});action(toolbar,"panel-top","在 Obsidian 中打开原文",()=>this.plugin.openURL(a.url));action(toolbar,"external-link","在浏览器中打开原文",()=>require("electron").shell.openExternal(a.url));}
    const article=pane.createDiv({cls:"ar-prose"});article.createEl("h1",{text:a.title});article.createDiv({cls:"ar-byline",text:[a.author,a.date?new Date(a.date).toLocaleString():"",this.plugin.data.feeds.find(f=>f.id===a.feed)?.title].filter(Boolean).join(" · ")});
    const content=safeArticle(a.html,a.url||this.plugin.data.feeds.find(f=>f.id===a.feed)?.url);content.className="ar-body";article.appendChild(content);
    content.addEventListener("click",event=>{const link=event.target.closest("a");if(link){event.preventDefault();if(link.href)this.plugin.openURL(link.href).catch(e=>new Notice(e.message));}});
    article.createDiv({cls:"ar-footnote",text:"内容来自订阅源，可能只含摘要；可尝试提取全文或打开原文。"});
  }
}
class AmberRSSReader extends Plugin {
  async onload(){
    this.controllers=new Set();this.queue=Promise.resolve();this.articles=[];this.stopped=false;
    try{const data=await this.loadData();if(data && (!Array.isArray(data.feeds)||!data.states||typeof data.states!=="object"))throw new Error("RSS 设置格式损坏，已停止加载以保护原文件");this.data=data||{version:1,feeds:[],states:{}};}catch(e){new Notice(e.message,10000);return;}
    this.cachePath=this.manifest.dir+"/cache.json";
    if(await this.app.vault.adapter.exists(this.cachePath)){try{const c=JSON.parse(await this.app.vault.adapter.read(this.cachePath));if(!Array.isArray(c))throw new Error();this.articles=c.filter(a=>typeof a.key==="string"&&typeof a.html==="string"&&this.data.feeds.some(f=>f.id===a.feed));}catch{await this.app.vault.adapter.copy(this.cachePath,this.cachePath+".backup-"+Date.now());new Notice("RSS 缓存损坏，已备份；订阅及阅读状态保留。");}}
    this.registerView(VIEW,leaf=>new ReaderView(leaf,this));this.addCommand({id:"open",name:"打开订阅阅读",callback:()=>this.open()});
    this.addCommand({id:"refresh",name:"刷新订阅",callback:()=>this.refresh()});
    this.registerInterval(window.setInterval(()=>this.refresh().catch(e=>new Notice(e.message)),30*60*1000));
    this.app.workspace.onLayoutReady(()=>{this.startTimer=setTimeout(()=>this.refresh().catch(e=>new Notice(e.message)),4000);});
  }
  onunload(){this.stopped=true;clearTimeout(this.startTimer);for(const c of this.controllers)c.abort();}
  async fetch(url,options={}){if(this.stopped)throw new Error("RSS 已停止");const c=new AbortController();this.controllers.add(c);try{return await download(url,{...options,signal:c.signal});}finally{this.controllers.delete(c);}}
  notify(){for(const l of this.app.workspace.getLeavesOfType(VIEW))l.view.render();}
  serial(fn){const result=this.queue.then(fn);this.queue=result.catch(()=>{});return result;}
  async atomic(path,value){const fs=require("fs/promises"),nodePath=require("path"),base=this.app.vault.adapter.getBasePath();const target=nodePath.join(base,path),tmp=target+".tmp";await fs.writeFile(tmp,JSON.stringify(value),"utf8");await fs.rename(tmp,target);}
  persist(){return this.serial(()=>this.atomic(this.manifest.dir+"/data.json",this.data));}
  persistCache(){return this.serial(()=>this.atomic(this.cachePath,this.articles));}
  async state(id,patch,render=true){this.data.states[id]={...this.data.states[id],...patch};await this.persist();if(render)this.notify();}
  async open(){let leaf=this.app.workspace.getLeavesOfType(VIEW).find(l=>l.getRoot()===this.app.workspace.rootSplit);if(!leaf){const browser=this.app.workspace.getLeavesOfType("webviewer").find(l=>l.getRoot()===this.app.workspace.rootSplit);leaf=browser?this.app.workspace.createLeafInParent(browser.parent,browser.parent.children.length):this.app.workspace.getLeaf("tab");await leaf.setViewState({type:VIEW,active:true});}await this.app.workspace.revealLeaf(leaf);}
  async upsertFeed(input){
    const url=webURL(input.url?.trim());if(!url)throw new Error("请填写不带账号密码的 HTTP(S) 订阅地址");
    if(this.data.feeds.some(f=>f.url===url&&f.id!==input.id))throw new Error("此订阅已经添加");
    if(!input.id&&this.data.feeds.length>=200)throw new Error("第一版最多支持 200 个订阅");
    const existing=this.data.feeds.find(f=>f.id===input.id);if(input.id&&!existing)throw new Error("订阅已删除，请重新打开编辑窗口");
    const feed={id:input.id||key("feed",url),url,title:input.title?.trim()||new URL(url).hostname,group:input.group?.trim()||""};
    if(existing&&existing.url!==url){for(const a of this.articles.filter(a=>a.feed===existing.id))delete this.data.states[a.key];this.articles=this.articles.filter(a=>a.feed!==existing.id);}
    if(existing)Object.assign(existing,feed);else this.data.feeds.push(feed);await this.persist();await this.persistCache();this.notify();
    this.refresh([feed.id]).catch(e=>new Notice(e.message));
  }
  async importFeeds(source){const incoming=importOPML(source);const unique=incoming.filter((f,i)=>incoming.findIndex(a=>a.url===f.url)===i&&!this.data.feeds.some(a=>a.url===f.url));if(this.data.feeds.length+unique.length>200)throw new Error("最多支持 200 个订阅，请拆分 OPML");for(const f of unique)this.data.feeds.push({...f,id:key("feed",f.url)});await this.persist();this.notify();new Notice("已导入 "+unique.length+" 个订阅");this.refresh().catch(e=>new Notice(e.message));}
  async removeFeed(id){this.data.feeds=this.data.feeds.filter(f=>f.id!==id);for(const a of this.articles.filter(a=>a.feed===id))delete this.data.states[a.key];this.articles=this.articles.filter(a=>a.feed!==id);await this.persist();await this.persistCache();this.notify();}
  async refresh(ids){
    if(this.stopped)return;if(this.refreshing){this.refreshAgain=true;return;}this.refreshing=true;this.notify();
    const pending=this.data.feeds.filter(f=>!ids||ids.includes(f.id));
    try{const worker=async()=>{while(pending.length&&!this.stopped){const f=pending.shift(),url=f.url;try{const r=await this.fetch(url);const parsed=parseFeed(r.data,{...f,url:r.url});if(!this.data.feeds.includes(f)||f.url!==url)continue;
      this.articles=[...this.articles.filter(a=>a.feed!==f.id),...mergeArticles(this.articles.filter(a=>a.feed===f.id),parsed.articles,this.data.states)];if(parsed.title&&f.title===new URL(url).hostname)f.title=parsed.title;f.updated=new Date().toISOString();delete f.error;
    }catch(e){if(this.data.feeds.includes(f))f.error=e.message;}}};await Promise.all([worker(),worker(),worker()]);
      this.articles.sort((a,b)=>(b.date||"").localeCompare(a.date||""));this.articles=this.articles.filter((a,i)=>i<5000||this.data.states[a.key]?.star);
      await this.persistCache();await this.persist();
    }finally{this.refreshing=false;this.notify();if(this.refreshAgain&&!this.stopped){this.refreshAgain=false;this.refresh().catch(e=>new Notice(e.message));}}
  }
  async openURL(url){url=webURL(url);if(!url)throw new Error("链接无效");if(!this.app.internalPlugins.getPluginById("webviewer")?.enabled)return require("electron").shell.openExternal(url);let leaf=this.webLeaf;
    if(!leaf||!this.app.workspace.getLeafById(leaf.id)){const central=this.app.workspace.getLeavesOfType(VIEW)[0];leaf=central?this.app.workspace.createLeafInParent(central.parent,central.parent.children.length):this.app.workspace.getLeaf("tab");this.webLeaf=leaf;}
    await leaf.setViewState({type:"webviewer",state:{url},active:true});await this.app.workspace.revealLeaf(leaf);
  }
  async openSaved(file){let leaf=this.app.workspace.getLeavesOfType("markdown").find(l=>l.getRoot()===this.app.workspace.rootSplit&&l.view.file?.path===file.path);if(!leaf){const reader=this.app.workspace.getLeavesOfType(VIEW)[0];leaf=reader?this.app.workspace.createLeafInParent(reader.parent,reader.parent.children.length):this.app.workspace.getLeaf("tab");}await leaf.openFile(file,{active:true});await this.app.workspace.revealLeaf(leaf);}
  async ensureFolder(path){for(const part of path.split("/").map((_,i,a)=>a.slice(0,i+1).join("/"))){const f=this.app.vault.getAbstractFileByPath(part);if(!f)await this.app.vault.createFolder(part);else if(f instanceof TFile)throw new Error("目标文件夹位置存在同名文件");}}
  async saveArticle(a,images){
    if(this.saving)throw new Error("正在保存文章，请稍候");this.saving=true;
    try{const existing=this.data.states[a.key]?.saved;const note=existing&&this.app.vault.getAbstractFileByPath(existing);if(note instanceof TFile){await this.openSaved(note);new Notice("已打开保存过的笔记");return;}
      // Frontmatter identity survives user renames/moves and a lost local saved-path pointer.
      const found=this.app.vault.getMarkdownFiles().find(f=>this.app.metadataCache.getFileCache(f)?.frontmatter?.rss_id===a.key);if(found){await this.state(a.key,{saved:found.path},false);await this.openSaved(found);return;}
      const folder="RSS/收藏";await this.ensureFolder(folder);const date=(a.date||new Date().toISOString()).slice(0,10),base=folder+"/"+date+" "+filename(a.title);let path=base+".md",i=2;while(this.app.vault.getAbstractFileByPath(path))path=base+" "+i+++".md";
      const dom=safeArticle(a.html,a.url||this.data.feeds.find(f=>f.id===a.feed)?.url);let failures=0;
      if(images){const material=folder+"/素材/"+filename(path.split("/").pop().slice(0,-3))+"-"+a.key.slice(0,8);const imgs=[...dom.querySelectorAll("img")];if(imgs.length>30)new Notice("本次最多下载 30 张图片，其余保留远程链接");for(const img of imgs.slice(0,30)){try{const r=await this.fetch(img.src,{binary:true,maxBytes:15*1024*1024});const b=r.data;let ext="";if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext="png";else if(b[0]===255&&b[1]===216&&b[2]===255)ext="jpg";else if(/^GIF8[79]a/.test(b.subarray(0,6).toString()))ext="gif";else if(b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP")ext="webp";else throw new Error("不支持的图片格式");await this.ensureFolder(material);let dest=material+"/"+key("image",img.src).slice(0,16)+"."+ext;let suffix=2;while(this.app.vault.getAbstractFileByPath(dest))dest=material+"/"+key("image",img.src).slice(0,16)+"-"+suffix+++"."+ext;await this.app.vault.createBinary(dest,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));img.setAttribute("src","./素材/"+dest.split("/素材/")[1]);}catch{failures++;}}}
      let body=htmlToMarkdown(dom.innerHTML);
      const front={rss_id:a.key,title:a.title,source:a.url,author:a.author,published:a.date,tags:["rss"]};const yaml=Object.entries(front).map(([k,v])=>k+": "+JSON.stringify(v)).join("\n");
      const file=await this.app.vault.create(path,inertMarkdown("---\n"+yaml+"\n---\n\n# "+a.title.replace(/[\r\n]/g," ")+"\n\n"+body+"\n\n## 我的记录\n\n"));await this.state(a.key,{saved:file.path},false);await this.openSaved(file);new Notice(failures?"笔记已保存，"+failures+" 张图片下载失败，已保留远程链接":"笔记已保存");
    }finally{this.saving=false;}
  }
}
module.exports=AmberRSSReader;
