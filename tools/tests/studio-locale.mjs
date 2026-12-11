import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '../..');
const html = await fs.readFile(path.join(root, 'source/_widgets/tools/studio.html'), 'utf8');
const script = html.match(/<script id="studioLocale">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);

function locale(query = '', parentLanguage) {
  const document = { documentElement: { lang: 'zh-CN' }, title: '' };
  const window = { location: { search: query } };
  window.parent = parentLanguage ? { document: { documentElement: { lang: parentLanguage } } } : window;
  vm.runInNewContext(script, { window, document, URLSearchParams });
  return { ...window.StudioLocale, document };
}

assert.equal(locale().language, 'zh-CN');
assert.equal(locale('', 'en').language, 'en');
assert.equal(locale('?lang=zh-CN', 'en').language, 'zh-CN');
const en = locale('?lang=en');
assert.equal(en.document.title, 'RobotVis Studio · Motion Sequence Editor');
assert.equal(en.text('播放'), 'Play');
assert.equal(en.text('暂停'), 'Pause');
assert.equal(en.text('倍率'), 'Speed');
assert.equal(en.text('播放速率'), 'Playback speed');
assert.equal(en.text('以 0.25× 为步长，仅影响预览播放'), 'Adjust in 0.25× steps; affects preview playback only');
assert.equal(en.text('保存工程 ZIP'), 'Save project ZIP');
assert.equal(en.text('导出序列'), 'Export sequence');
assert.equal(en.text('目录/删除片段{count}.npz'), '目录/删除片段{count}.npz');
assert.equal(locale().text('导出序列'), '导出序列');

// Check every localized literal used by the actual editor, including parser,
// model-loading, project-restore and export diagnostics.
const labels = [...html.matchAll(/\brvText\(("(?:\\.|[^"\\])*")/g)]
  .map(match => JSON.parse(match[1]));
assert.ok(labels.length > 150);
for (const label of labels) assert.doesNotMatch(en.text(label), /[\u4e00-\u9fff]/, label);
console.log('PASS Studio language selection, UI and ' + labels.length + ' runtime translations');
