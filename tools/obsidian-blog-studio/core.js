"use strict";
const KINDS = { project:"项目",paper:"论文",bug:"排错",toolchain:"工具链",guide:"指南" };
const SNIPPETS = { verse:"竖排引用·逐行",prose:"竖排引用·折列",lyrics:"横排引用",note:"高亮块",fold:"折叠块",label:"行内标签",widget:"Html 部件" };
function filename(title) {
  const text=String(title||"").trim().normalize("NFC");
  if(!text||text.length>150||/[\x00-\x1f/\\]/.test(text)||text.startsWith(".")||/[. ]$/.test(text))throw new Error("标题不能为空，且不能作为路径或隐藏文件名。");
  const safe=text.replace(/[<>:"|?*]+/g,"-").replace(/\s*-\s*/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").replace(/\.md$/i,"");
  if(!safe||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(safe))throw new Error("请更换文件标题。");
  return safe+".md";
}
function isArticle(path){return /^(?:_posts|_drafts)\/.+\.md$/i.test(path||"");}
function publicationPath(filePath,status){
  if(!['draft','published'].includes(status)||!isArticle(filePath)||/[\\\x00-\x1f]/.test(filePath))throw new Error("无效的文章发布状态或路径。");
  const relative=filePath.replace(/^_(?:posts|drafts)\//,'');if(relative.split('/').some(part=>!part||part==='.'||part==='..'))throw new Error("文章路径不能包含上级目录。");
  return (status==='published'?'_posts/':'_drafts/')+relative;
}
function category(path, metadata={}) { return path.startsWith("_drafts/")?"draft":metadata.section==="thoughts"?"thought":"post"; }
function renderScaffold(template,fields,codec) {
  const match=String(template||"").match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  const rendered=(match?.[1]||"").replace(/{{\s*title\s*}}/g,"BLOG_STUDIO_TITLE").replace(/{{\s*date\s*}}/g,"BLOG_STUDIO_DATE");
  const meta=(rendered.trim()?codec.parse(rendered):{})||{};
  meta.title=fields.title;meta.date=fields.date;
  if(fields.type==="thought"){meta.section="thoughts";delete meta.kind;delete meta.tags;}
  else {if(meta.section==="thoughts")delete meta.section;meta.kind=fields.kind||"guide";meta.tags=fields.tags||[];}
  if(fields.translate===false)meta.translate=false;else if(meta.translate===false)delete meta.translate;
  const body=match?String(template).slice(match[0].length):String(template||"");
  return "---\n"+codec.stringify(meta).trimEnd()+"\n---\n\n"+body.trimStart();
}
function snippet(kind, selection="", options={}) {
  if(!(kind in SNIPPETS))throw new Error("未知特殊格式。");
  const title=String(options.title||"").trim();
  if(/[\r\n]|%}/.test(title))throw new Error("出处或标题不能包含换行或结束符。");
  const level=["info","success","warning","danger","primary","default"].includes(options.level)?options.level:"info";
  let start,end;
  if(["verse","prose","lyrics"].includes(kind)) {start="{% verse"+(kind==="verse"?"":" "+kind)+(title?" @"+title:"")+" %}\n";end="\n{% endverse %}";}
  if(kind==="note"){start="{% note "+level+" %}\n";end="\n{% endnote %}";}
  if(kind==="fold"){start="{% fold "+level+" @"+(title||"展开查看")+" %}\n";end="\n{% endfold %}";}
  if(kind==="label"){start="{% label "+level+" @";end=" %}";}
  if(kind==="widget"){
    const id=String(options.widget||"").trim();
    if(!/^[\w\u3400-\u9fff/-]+$/.test(id)||id.includes(".."))throw new Error("请选择已有小部件。");
    const height=Math.max(80,Math.min(1600,Number(options.height)||460));
    start="{% widget "+id+" "+height+" @"+(title||id)+" %}\n";end="\n{% endwidget %}";
  }
  return {text:start+selection+end,cursor:start.length+(selection?selection.length:0)};
}
function routeURL(origin,route){
  const base=new URL(origin);if(!["http:","https:"].includes(base.protocol))throw new Error("预览地址必须使用 HTTP(S)。");
  const parts=String(route||"").replace(/^\/+/,"").split("/").map(s=>{try{return encodeURIComponent(decodeURIComponent(s));}catch{return encodeURIComponent(s);}});
  return new URL(parts.join("/"),base.href.endsWith("/")?base.href:base.href+"/").href;
}
function filterArticles(entries,filter,query=""){
  const q=query.trim().toLocaleLowerCase();
  return entries.filter(e=>(filter==="all"||e.category===filter)&&(!q||(e.title+" "+e.path).toLocaleLowerCase().includes(q))).sort((a,b)=>b.mtime-a.mtime||a.path.localeCompare(b.path,"zh-CN"));
}
module.exports={KINDS,SNIPPETS,filename,isArticle,publicationPath,category,renderScaffold,snippet,routeURL,filterArticles};
