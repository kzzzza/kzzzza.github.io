import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '../..');
const html = await fs.readFile(path.join(root, 'source/_widgets/tools/studio.html'), 'utf8');
const start = html.indexOf('// A view scale only:');
const end = html.indexOf('function renderTrack(){', start);
assert.ok(start >= 0 && end > start);
const code = html.slice(start, end);

function verify(durations, rate, viewportWidth, transitions = false) {
  const clips = durations.map((_, i) => ({ id: i, join: { alignXY: true, alignYaw: true, duration: 0 } }));
  const segments = durations.flatMap((seconds, i) => {
    const clip = { kind: 'clip', clip: clips[i], count: Math.max(1, Math.round(seconds * rate)) };
    if (!transitions || !i) return [clip];
    clips[i].join.duration = 0.4;
    return [{ kind: 'transition', clip: clips[i], count: Math.round(0.4 * rate) }, clip];
  });
  const layout = { segments, total: segments.reduce((n, segment) => n + segment.count, 0) };
  const original = JSON.stringify({ clips, layout });
  const wrap = { clientWidth: viewportWidth };
  const context = vm.createContext({ clips, layout, fps: () => rate, $: () => wrap });
  vm.runInContext(code, context);
  const result = () => JSON.parse(vm.runInContext('JSON.stringify({bounds:timelineZoomBounds(),width:timelineContentWidth(timelineScale())})', context));
  for (const width of [viewportWidth, 320, viewportWidth]) {
    wrap.clientWidth = width;
    const { bounds, width: contentWidth } = result();
    assert.ok(Number.isFinite(bounds.fit) && bounds.fit > 0);
    assert.ok(bounds.min < bounds.fit && bounds.fit <= bounds.max);
    assert.ok(contentWidth <= width - 28 + 1e-5, 'The whole sequence must fit, including joins and gaps');
    const smaller = vm.runInContext('timelineContentWidth(timelineZoomBounds().min)', context);
    assert.ok(smaller < contentWidth);
  }
  assert.equal(JSON.stringify({ clips, layout }), original, 'Zoom must not edit motion or trim data');
}

verify([7200], 50, 1400);
verify([3600, 7200, 0.1], 240, 1100, true);
verify(Array(100).fill(0.02), 50, 1400);
verify([0.02], 50, 1400);
verify([600, 0.4, 1800], 1, 800);

// Exercise actual edge gestures against a rendered-width mock. They must keep
// all editing state intact, including keys that the former trim gesture removed.
for (const side of ['left', 'right']) for (const delta of [-80, 80]) {
  const clip = { id: 'clip', start: 10, end: 110, keys: [{ id: 'keep', frame: 105 }], join: { duration: 1, keys: [{ at: 0.5 }] } };
  const segment = { kind: 'clip', clip, count: 200, start: 0 };
  const layout = { total: 200, segments: [segment], visual: [{ segment, start: 0, width: 400 }] };
  const wrap = { clientWidth: 1000, scrollLeft: 0 }, listeners = new Map();
  const original = JSON.stringify({ clip, total: layout.total, playFrame: 75, selectedKeyId: 'keep' });
  let context;
  context = vm.createContext({
    clips: [clip], layout, fps: () => 50, $: () => wrap,
    playFrame: 75, selectedKeyId: 'keep',
    window: { addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) },
    renderTrack() { vm.runInContext('layout.visual[0].width=visualWidth(layout.segments[0],timelineScale())', context); },
    updatePlayhead() {}
  });
  vm.runInContext(code, context);
  vm.runInContext(`timelineView.fit=false;timelineView.scale=100;startClipZoom({button:0,clientX:400,preventDefault(){},stopPropagation(){}},layout.segments[0],'${side}',400)`, context);
  listeners.get('pointermove')({ clientX: 400 + delta });
  const scale = vm.runInContext('timelineView.scale', context);
  assert.equal(scale > 100, side === 'right' ? delta > 0 : delta < 0, 'Outward dragging must zoom in');
  listeners.get('pointerup')();
  assert.equal(listeners.size, 0, 'Gesture listeners must be removed');
  const after = JSON.stringify({ clip, total: layout.total, playFrame: vm.runInContext('playFrame', context), selectedKeyId: vm.runInContext('selectedKeyId', context) });
  assert.equal(after, original, 'Edge dragging must preserve trims, clip/transition keys, duration, playhead and selection');
}
console.log('PASS adaptive zoom, edge gestures in both directions and unchanged trims, keys, duration, playhead and selection');
