import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import Hexo from 'hexo';
import yaml from 'js-yaml';

// Use real source processing, generators and templates in an isolated site.
// Keep translations on disk across builds to cover opting out after publishing.
const ROOT = path.resolve(import.meta.dirname, '../..');
const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'kz-translation-opt-out-'));
const posts = [
  { name: 'note', section: 'notes', reviewed: false },
  { name: 'thought', section: 'thoughts', reviewed: true },
  { name: 'default', section: 'notes', translate: undefined },
  { name: 'enabled', section: 'notes', translate: true }
];
const route = post => `2026/10/01/${post.name}/`;

async function writePost(post, translate) {
  await fs.writeFile(path.join(fixture, 'source/_posts', `${post.name}.md`),
    '---\n' + yaml.dump({
      title: `Chinese ${post.name}`,
      date: '2026-10-01 12:00:00',
      section: post.section,
      tags: [post.name],
      categories: [post.name],
      ...(translate === undefined ? {} : { translate })
    }) + '---\n中文正文。\n');
}

async function build() {
  const hexo = new Hexo(fixture, { silent: true });
  try {
    await hexo.init();
    await hexo.call('generate');
  } finally {
    await hexo.exit();
  }
}

const html = file => fs.readFile(path.join(fixture, 'public', file), 'utf8');

try {
  for (const dir of ['source/_posts', 'i18n/en', 'tools']) {
    await fs.mkdir(path.join(fixture, dir), { recursive: true });
  }
  for (const name of ['node_modules', 'themes']) {
    await fs.symlink(path.join(ROOT, name), path.join(fixture, name));
  }
  for (const name of ['package.json', '_config.yml', '_config.kz.yml']) {
    await fs.copyFile(path.join(ROOT, name), path.join(fixture, name));
  }
  await fs.copyFile(path.join(ROOT, 'tools/translate.mjs'), path.join(fixture, 'tools/translate.mjs'));
  await fs.symlink(path.join(ROOT, 'tools/lib'), path.join(fixture, 'tools/lib'));

  for (const post of posts) {
    await writePost(post, post.translate);
    await fs.writeFile(path.join(fixture, 'i18n/en', `${post.name}.md`),
      '---\n' + yaml.dump({
        source: `source/_posts/${post.name}.md`,
        title: `English ${post.name}`,
        reviewed: post.reviewed === true
      }) + '---\nEnglish body.\n');
  }

  await build();
  for (const post of posts) {
    assert.match(await html(`en/${route(post)}index.html`), /English body/);
    assert.match(await html(`${route(post)}index.html`), /hreflang="en"/);
  }

  for (const post of posts.slice(0, 2)) await writePost(post, false);

  // Forced runs must still honour the source opt-out, with no API calls.
  for (const post of posts.slice(0, 2)) {
    const status = execFileSync(process.execPath, [
      path.join(fixture, 'tools/translate.mjs'), '--status', '--force',
      '--force-reviewed', '--only', `${post.name}.md`
    ], { encoding: 'utf8' });
    assert.match(status, /\(translate: false\)/);
    assert.doesNotMatch(status, /▸/);
  }

  await build();
  const englishListings = await html('en/notes/index.html') + await html('en/thoughts/index.html');
  const chineseFeed = await html('atom.xml');
  const englishFeed = await html('en/atom.xml');
  for (const post of posts.slice(0, 2)) {
    const chinese = await html(`${route(post)}index.html`);
    assert.match(chinese, /中文正文/);
    assert.doesNotMatch(chinese, /hreflang="en"/);
    assert.match(chineseFeed, new RegExp(`Chinese ${post.name}`));
    assert.doesNotMatch(englishListings + englishFeed, new RegExp(`English ${post.name}`));
    await assert.rejects(fs.access(path.join(fixture, 'public/en', route(post), 'index.html')),
      { code: 'ENOENT' });
    assert.match(await fs.readFile(path.join(fixture, 'i18n/en', `${post.name}.md`), 'utf8'),
      /English body/);
  }
  assert.match(await html('notes/index.html'), /Chinese note/);
  assert.match(await html('thoughts/index.html'), /Chinese thought/);
  await assert.rejects(fs.access(path.join(fixture, 'public/en/tags/note/index.html')), { code: 'ENOENT' });
  await assert.rejects(fs.access(path.join(fixture, 'public/en/categories/note/index.html')), { code: 'ENOENT' });
  for (const post of posts.slice(2)) {
    assert.match(await html(`en/${route(post)}index.html`), /English body/);
    assert.match(englishListings + englishFeed, new RegExp(`English ${post.name}`));
  }

  // Both removing the flag and setting it to true restore existing output.
  await writePost(posts[0], undefined);
  await writePost(posts[1], true);
  await build();
  for (const post of posts.slice(0, 2)) {
    assert.match(await html(`en/${route(post)}index.html`), /English body/);
    assert.match(await html(`${route(post)}index.html`), /hreflang="en"/);
    assert.match(await html('en/atom.xml'), new RegExp(`English ${post.name}`));
  }
  console.log('Translation opt-out passed: existing output removed, Chinese retained, opt-in restored.');
} finally {
  await fs.rm(fixture, { recursive: true, force: true });
}
