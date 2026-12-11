import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '../..');
const script = await fs.readFile(path.join(root, 'themes/kz/source/js/studio-workspace.js'), 'utf8');
const origin = 'https://blog.example';
const classes = () => ({ values: new Set(), toggle(name, value) { value ? this.values.add(name) : this.values.delete(name); } });
const messages = [], scrolls = [], frames = [];
const windowEvents = new Map(), documentEvents = new Map();
const frame = { contentWindow: { postMessage: (data, target) => messages.push({ data, target }) }, focus() {} };
const page = { classList: classes(), querySelector: () => frame };
const document = { documentElement: { classList: classes() }, querySelector: () => page, addEventListener: (name, fn) => documentEvents.set(name, fn) };
const window = { location: { origin }, scrollY: 345, scrollTo: (x, y) => scrolls.push([x, y]), addEventListener: (name, fn) => windowEvents.set(name, fn) };
vm.runInNewContext(script, { window, document, requestAnimationFrame: callback => frames.push(callback) });
const send = (value, source = frame.contentWindow, from = origin) => windowEvents.get('message')({ source, origin: from, data: { type: 'studio-workspace', expanded: value } });
const isOpen = () => document.documentElement.classList.values.has('studio-workspace-open');
const renderFrames = () => { while (frames.length) frames.shift()(); };

send(true, {}, origin);send(true, frame.contentWindow, 'https://other.example');
assert.equal(isOpen(), false, 'Other windows and origins cannot expand the editor');
send(true);assert.equal(isOpen(), true);assert(page.classList.values.has('studio-workspace-expanded'));
window.scrollY = 0;send(false);assert.equal(isOpen(), false);renderFrames();
assert.deepEqual(scrolls, [[0, 345]], 'Exiting restores the original page scroll position');

window.scrollY = 200;send(true);send(false);send(true);renderFrames();
assert.equal(scrolls.length, 1, 'A pending scroll restoration must not disturb a newly expanded editor');
let prevented = false;
documentEvents.get('keydown')({ key: 'Escape', preventDefault() { prevented = true; } });
assert.equal(isOpen(), false);assert.equal(prevented, true);
const exits=messages.filter(message=>message.data.type==='studio-workspace-exit');
assert.equal(exits.length, 1);assert.equal(exits[0].target, origin);
assert.ok(messages.some(message=>message.data.type==='studio-workspace-ready'&&message.data.expanded), 'The child is notified only after the parent expands');
console.log('PASS trusted iframe expansion, ignored foreign messages, Escape synchronization and scroll restoration');
