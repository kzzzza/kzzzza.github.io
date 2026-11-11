const {test}=require('node:test'),assert=require('node:assert/strict');
const c=require('./core');
test('URL permits HTTP(S) only and resolves relative images',()=>{assert.equal(c.webURL('javascript:alert(1)'), '');assert.equal(c.webURL('file:///tmp/a'),'');assert.equal(c.webURL('https://user:pass@example.org'),'');assert.equal(c.webURL('../a.png','https://example.org/feed/posts/'),'https://example.org/feed/a.png');});
test('merge updates existing items, retains favorites past the limit, sorts dates',()=>{const a={key:'a',date:'2026-01-01'},b={key:'b',date:'2026-01-02'};assert.deepEqual(c.mergeArticles([a],[b,{...b,title:'updated'}],{a:{star:true}},1),[{...b,title:'updated'},a]);});
test('article identity separates feeds',()=>assert.notEqual(c.key('a','1'),c.key('b','1')));
test('OPML safely escapes user text',()=>{const s=c.exportOPML([{url:'https://example.org/?x=1&b=2',title:'<A>"',group:'R&D'}]);assert.ok(s.includes('&lt;A&gt;&quot;'));assert.ok(s.includes('R&amp;D'));});
test('filenames cannot escape the destination',()=>{assert.ok(!/[\/\\<>:*?]/.test(c.filename('../../bad:name')));assert.equal(c.filename(''),'未命名文章');});
test('saved imports neutralize executable Obsidian plugin syntax',()=>{const s=c.inertMarkdown('```dataviewjs\n1\n```\n<% test %>\n`=dv.pages()`');assert.ok(!s.includes('```dataviewjs'));assert.ok(!s.includes('<%'));assert.ok(!s.includes('`='));assert.equal(s.split('\n')[2],'```');});
