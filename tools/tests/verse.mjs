import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import Hexo from 'hexo';

const ROOT = path.resolve(import.meta.dirname, '../..');
const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'kz-verse-'));
const hexo = new Hexo(ROOT, { silent: true, output: fixture });

try {
  await hexo.init();
  const render = async (mode, body, source = '') => (await hexo.post.render(null, {
    content: `{% verse ${mode}${source ? ' @' + source : ''} %}\n${body}\n{% endverse %}`,
    engine: 'md'
  })).content;

  const lyrics = await render('lyrics', '第一行歌词\r\n第二行歌词\r\n\r\n下一节 2026 *原样* <script>&',
    '作者《歌名》 <署名>');
  assert.match(lyrics, /class="verse is-lyrics"/);
  assert.match(lyrics, /<span class="verse-line">第一行歌词<\/span><span class="verse-line">第二行歌词<\/span>/);
  assert.match(lyrics, /<span class="verse-line"><\/span><span class="verse-line">下一节 2026 \*原样\* &lt;script&gt;&amp;<\/span>/);
  assert.match(lyrics, /<span class="verse-src">作者《歌名》 &lt;署名&gt;<\/span>/);
  assert.doesNotMatch(lyrics, /<script>|<em>|verse-num/);

  const long = '长句歌词'.repeat(30);
  assert.ok((await render('lyrics', long)).includes(long), 'lyrics must not be truncated or rejected');
  assert.doesNotMatch(await render('lyrics', '没有署名'), /verse-src/);
  assert.equal((await render('lyrics', '\n\n第一节\n\n\n第二节\n\n')).match(/class="verse-line"/g).length, 4,
    'preserve consecutive stanza breaks without adding leading or trailing blank lines');

  assert.match(await render('', '明月幾時有\n把酒問青天'), /class="verse"/);
  const prose = await render('prose', long + '\n\n第二段 12');
  assert.match(prose, /class="verse is-prose"/);
  assert.match(prose, /<span class="verse-num">12<\/span>/);
  assert.doesNotMatch(prose, /<span class="verse-line"><\/span>/);
  await assert.rejects(render('', long), /a line is .* characters/);
  await assert.rejects(render('unknown', '正文'), /no such mode/);

  // Exercise the existing subset scanner without rebuilding the user's font.
  // A character used only in horizontal lyrics must be reported as missing.
  await fs.mkdir(path.join(fixture, 'tools'));
  await fs.mkdir(path.join(fixture, 'source/_posts'), { recursive: true });
  await fs.mkdir(path.join(fixture, 'source/fonts'), { recursive: true });
  await fs.mkdir(path.join(fixture, 'i18n/en'), { recursive: true });
  await fs.copyFile(path.join(ROOT, 'tools/versefont.mjs'), path.join(fixture, 'tools/versefont.mjs'));
  await fs.writeFile(path.join(fixture, 'source/_posts/lyrics.md'),
    '{% verse lyrics %}\n歌\n\n词\n{% endverse %}');
  await fs.writeFile(path.join(fixture, 'i18n/en/lyrics.md'),
    '{% verse lyrics %}\n曲\n{% endverse %}');
  await fs.writeFile(path.join(fixture, 'source/fonts/verse.woff2'), 'subset fixture');
  const manifest = path.join(fixture, 'source/fonts/verse.json');
  const checkFont = () => spawnSync(process.execPath, [path.join(fixture, 'tools/versefont.mjs'), '--check'],
    { encoding: 'utf8' });
  await fs.writeFile(manifest, JSON.stringify({ characters: ['歌'], unavailable: [] }));
  const missing = checkFont();
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /词/);
  assert.match(missing.stderr, /曲/);
  await fs.writeFile(manifest, JSON.stringify({ characters: ['歌', '词', '曲'], unavailable: [] }));
  assert.equal(checkFont().status, 0);
  console.log('Verse passed: lyrics, stanza breaks, escaping, vertical modes and shared font scanning.');
} finally {
  await hexo.exit();
  await fs.rm(fixture, { recursive: true, force: true });
}
