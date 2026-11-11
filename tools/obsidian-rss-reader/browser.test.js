// Run with the host DOM, inside Obsidian. Fixtures contain no real subscriptions.
module.exports = function run(api, assert, document) {
 const feed={id:'test',url:'https://example.org/feed.xml'};
 const rss=api.parseFeed('<rss version="2.0" xmlns:content="urn:content"><channel><title>Test</title><item><guid>one</guid><title>A &amp; B</title><link>https://example.org/a</link><pubDate>Tue, 03 Nov 2026 12:00:00 GMT</pubDate><content:encoded><![CDATA[<p>正文</p>]]></content:encoded></item></channel></rss>',feed);
 assert.equal(rss.articles[0].title,'A & B');assert.equal(rss.articles[0].html,'<p>正文</p>');
 const atom=api.parseFeed('<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom</title><entry><id>1</id><title>Entry</title><link href="/entry"/><content type="html">&lt;p&gt;Atom body&lt;/p&gt;</content></entry></feed>',feed);assert.equal(atom.articles[0].url,'https://example.org/entry');assert.equal(atom.articles[0].html,'<p>Atom body</p>');
 assert.throws(()=>api.parseFeed('<rss>bad',feed));assert.throws(()=>api.parseFeed('<!DOCTYPE a><rss/>',feed));
 const opml=api.importOPML('<opml version="2.0"><body><outline text="Research"><outline text="Blog" xmlUrl="https://example.org/feed"/></outline></body></opml>');assert.equal(opml[0].group,'Research');
 const safe=api.safeArticle('<script>alert(1)</script><iframe src="https://example.org"></iframe><img src="/a.png" onerror="alert(1)"><a href="javascript:alert(1)">bad</a><p style="color:red" onclick="x()">Text</p><svg><script>x()</script></svg>','https://example.org/post');
 assert.equal(safe.querySelectorAll('script,iframe,svg,[onerror],[onclick],[style]').length,0);assert.equal(safe.querySelector('img').getAttribute('src'),'https://example.org/a.png');assert.equal(safe.querySelector('a').hasAttribute('href'),false);assert.equal(api.safeArticle('<img src="/a.png">','https://example.org',false).querySelectorAll('img').length,0);
 assert.throws(()=>api.fullText('<main>short</main>'));
 const full=api.fullText('<article><nav>Navigation</nav><p>'+'A'.repeat(250)+'</p></article>');assert.ok(!full.includes('Navigation'));assert.ok(full.includes('AAA'));
 return 'RSS/Atom, OPML, malformed XML, safe rendering and best-effort extraction passed';
};
