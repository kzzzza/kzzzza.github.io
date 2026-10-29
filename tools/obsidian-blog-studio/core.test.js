"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {filename,isArticle,category,renderScaffold,snippet,routeURL,filterArticles}=require('./core');
const codec={parse:JSON.parse,stringify:v=>JSON.stringify(v,null,2)};
test('Unicode filenames work and paths/reserved names cannot escape the article folder',()=>{
 assert.equal(filename(' 测试 文章.md '),'测试 文章.md');assert.equal(filename('A: "B"'),'A-B.md');for(const name of ['../outside','/root','a\\b','CON','a\u0000b',''])assert.throws(()=>filename(name));
});
test('scaffold metadata and body survive while titles are safely serialized',()=>{
 const source='---\n{"title":"old","layout":"custom","translate":false}\n---\n\n<!-- custom help -->\nbody';
 const fields={title:'示例 "引用"',date:'2027-01-01 12:00:00',type:'post',kind:'paper',tags:['A:B'],translate:true};
 const output=renderScaffold(source,fields,codec),meta=JSON.parse(output.match(/^---\n([\s\S]*?)\n---/)[1]);
 assert.equal(meta.title,fields.title);assert.equal(meta.layout,'custom');assert.deepEqual(meta.tags,['A:B']);assert.ok(!('translate' in meta));assert.ok(output.endsWith('<!-- custom help -->\nbody'));
});
test('thoughts preserve their stream and remove note taxonomy',()=>{
 const out=renderScaffold('---\n{"kind":"paper","tags":["old"]}\n---\n\ntext',{title:'Thought',date:'2027-01-01',type:'thought',translate:false},codec);
 const meta=JSON.parse(out.match(/^---\n([\s\S]*?)\n---/)[1]);assert.equal(meta.section,'thoughts');assert.equal(meta.translate,false);assert.ok(!('kind'in meta));assert.ok(!('tags'in meta));
});
test('selection is wrapped unchanged in all three verse formats',()=>{
 const text='第一段\n\n第二段 **原样**';
 for(const kind of ['verse','prose','lyrics']){const out=snippet(kind,text,{title:'作者《作品》'});assert.ok(out.text.includes('\n'+text+'\n'));assert.ok(out.text.endsWith('{% endverse %}'));assert.equal(out.text.slice(0,out.cursor).endsWith(text),true);}
});
test('empty blocks position the cursor inside, and widget inputs must name local IDs',()=>{
 const out=snippet('note','',{level:'warning'});assert.equal(out.text.slice(0,out.cursor),'{% note warning %}\n');
 assert.throws(()=>snippet('widget','',{widget:'../escape'}));assert.throws(()=>snippet('prose','',{title:'bad %}'}));assert.match(snippet('widget','',{widget:'counter',title:'计数器',height:180}).text,/{% widget counter 180 @计数器 %}/);
});
test('current article preview URLs preserve project subpaths and encode Unicode exactly once',()=>{
 assert.equal(routeURL('http://127.0.0.1:4000/demo/','2027/标题/'),'http://127.0.0.1:4000/demo/2027/%E6%A0%87%E9%A2%98/');assert.equal(routeURL('http://localhost:4000/','%E6%A0%87%E9%A2%98/'),'http://localhost:4000/%E6%A0%87%E9%A2%98/');assert.equal(routeURL('http://localhost:4000/','100%/'),'http://localhost:4000/100%25/');assert.throws(()=>routeURL('javascript:alert(1)','x'));
});
test('draft status takes precedence while metadata distinguishes notes and thoughts',()=>{
 assert.equal(category('_drafts/a.md',{section:'thoughts'}),'draft');assert.equal(category('_posts/a.md',{section:'thoughts'}),'thought');assert.equal(category('_posts/a.md',{}),'post');assert.equal(isArticle('_dashboard/a.md'),false);assert.equal(isArticle('_posts/nested/a.md'),true);
 const entries=[{path:'_posts/a.md',category:'post',title:'Alpha',mtime:1},{path:'_drafts/b.md',category:'draft',title:'Beta',mtime:2}];assert.deepEqual(filterArticles(entries,'all','ALP').map(e=>e.title),['Alpha']);assert.deepEqual(filterArticles(entries,'draft').map(e=>e.title),['Beta']);
});

test('quoted scaffold placeholders do not break when the article title contains YAML punctuation',()=>{
 const out=renderScaffold('---\n{"title":"{{ title }}","date":"{{ date }}"}\n---\n\nbody',{title:'A: "B"',date:'2027-01-01',type:'post'},codec);
 assert.equal(JSON.parse(out.match(/^---\n([\s\S]*?)\n---/)[1]).title,'A: "B"');
});
test('publication transitions preserve nested article names and refuse path escapes',()=>{const {publicationPath}=require('./core');assert.equal(publicationPath('_drafts/nested/示例.md','published'),'_posts/nested/示例.md');assert.equal(publicationPath('_posts/nested/示例.md','draft'),'_drafts/nested/示例.md');for(const file of ['_drafts/../escape.md','_drafts//empty.md','outside.md','_drafts/a\\b.md'])assert.throws(()=>publicationPath(file,'published'));assert.throws(()=>publicationPath('_drafts/a.md','invalid'));});
