import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '../..');
const three = await fs.readFile(path.join(root, 'source/assets/vendor/three-0.160.0/build/three.module.js'), 'utf8');
const THREE = await import('data:text/javascript;base64,' + Buffer.from(three).toString('base64'));
const html = await fs.readFile(path.join(root, 'source/_widgets/tools/studio.html'), 'utf8');
const code = html.slice(html.indexOf('function selectedClip(){'), html.indexOf('function setPlay(value){'));
const rate = { value: 10 };
function motion(offset) {
  return {
    frames: 5, fps: 10, jointNames: ['a', 'b'],
    rootPos: Float32Array.from(Array.from({ length: 5 }, (_, i) => [offset + i, 0, 1]).flat()),
    rootQuat: Float32Array.from(Array(5).fill([0, 0, 0, 1]).flat()),
    dof: new Float32Array(10)
  };
}
const clips = [0, 10].map((offset, i) => ({
  id: String(i), sourceId: String(i), motion: motion(offset), start: 0, end: 5, keys: [],
  join: { alignXY: false, alignYaw: false, duration: i ? 1 : 0, curve: 'linear', keys: [] }
}));
const context = vm.createContext({
  THREE, Float32Array, clips, fps: () => rate.value,
  identityAlign: () => ({ angle: 0, dx: 0, dy: 0 }), layout: {}, playFrame: 0,
  selectedClipId: '1', selectedKeyId: null, selectedRegion: 'transition'
});
vm.runInContext(code, context);
const run = text => vm.runInContext(text, context);
const pose = frame => run(`poseAt(${frame})`);
const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${a} != ${b}`));
const snapshot = () => JSON.stringify(clips.map(c => ({ motion: c.motion, start: c.start, end: c.end, keys: c.keys })));
const original = snapshot();

run('rebuildLayout()');
let gap = run('transitionFor(clips[1])');
assert.equal(gap.count, 10);
assert.equal(run('layout.total'), 20);
for (const curve of ['linear', 'cubic', 'quintic']) {
  clips[1].join.curve = curve;run('rebuildLayout()');
  for (let i = 0; i < gap.count; i++) {
    const expected = run(`interpolatePose(transitionFor(clips[1]).from,transitionFor(clips[1]).to,curveValue('${curve}',${(i + 1) / 11}))`);
    near(pose(gap.start + i).pos, expected.pos);
  }
}
clips[1].join.curve = 'linear';
const guides = [
  { id: 'guide-a', at: 3 / 11, pos: [5, 2, 2], quat: [0, 0, Math.SQRT1_2, Math.SQRT1_2], dof: [0.4, -0.3] },
  { id: 'guide-b', at: 8 / 11, pos: [9, -1, 3], quat: [0, 0, 1, 0], dof: [-0.2, 0.8] }
];
clips[1].join.keys = guides;run('rebuildLayout()');
for (const { key, index } of run('transitionKeyFrames(transitionFor(clips[1]))')) {
  const p = pose(gap.start + index);near(p.pos, key.pos);near(p.quat, key.quat);near(p.dof, key.dof);
}
near(pose(gap.start + 4).pos, [6.6, 0.8, 2.4]);
near(pose(gap.start - 1).pos, [4, 0, 1]);
near(pose(gap.start + gap.count).pos, [10, 0, 1]);
for (const curve of ['linear', 'cubic', 'quintic']) {
  clips[1].join.curve = curve;run('rebuildLayout()');
  for (let i = 0; i < gap.count; i++) assert.ok(Math.abs(Math.hypot(...pose(gap.start + i).quat) - 1) < 1e-6);
}
clips[1].join.duration = 0.3;run('rebuildLayout()');
let slots = run('transitionKeyFrames(transitionFor(clips[1]))');
assert.equal(new Set(slots.map(item => item.index)).size, 2);
assert.ok(slots.every(item => item.index >= 0 && item.index < 3));
rate.value = 1;run('rebuildLayout()');gap = run('transitionFor(clips[1])');
assert.equal(gap.count, 2, 'A shorter gap must retain a separate sample for every guide');
slots = run('transitionKeyFrames(transitionFor(clips[1]))');
for (const { key, index } of slots) near(pose(gap.start + index).pos, key.pos);
assert.equal(snapshot(), original, 'Transition guides must not modify source clips, trims or clip keys');
assert.deepEqual(clips[1].join.keys, guides, 'Resizing and FPS changes must preserve guide data');

delete clips[1].join.keys;rate.value = 10;clips[1].join.duration = 1;run('rebuildLayout()');
assert.equal(run('transitionKeyFrames(transitionFor(clips[1])).length'), 0, 'Old projects without transition keys remain valid');

const oldAlign = run("normalizeJoin({mode:'align',duration:.25,curve:'cubic'})");
assert.equal(oldAlign.duration, 0);assert.equal(oldAlign.alignXY, true);assert.equal(oldAlign.alignYaw, true);
const oldTransition = run("normalizeJoin({mode:'transition',duration:2,curve:'linear'})");
assert.equal(oldTransition.duration, 2);assert.equal(oldTransition.alignXY, false);assert.equal(oldTransition.alignYaw, false);
const rotated = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
clips[1].motion.rootQuat = Float32Array.from(Array(5).fill(rotated).flat());
for (const alignXY of [false, true]) for (const alignYaw of [false, true]) {
  clips[1].join = { alignXY, alignYaw, duration: 1, curve: 'quintic', keys: guides };
  run('rebuildLayout()');gap = run('transitionFor(clips[1])');
  near(gap.to.pos, alignXY ? [4, 0, 1] : [10, 0, 1]);
  near(gap.to.quat, alignYaw ? [0, 0, 0, 1] : rotated);
  near(pose(gap.start + gap.count).pos, gap.to.pos);
  for (const item of run('transitionKeyFrames(transitionFor(clips[1]))')) near(pose(gap.start + item.index).pos, item.key.pos);
}
clips[1].join.duration = 0;run('rebuildLayout()');
assert.equal(run('transitionFor(clips[1])'), null);
assert.equal(clips[1].join.keys.length, 2, 'Direct joining must retain guides for reuse');
// Reproduce a cut after inserting a neutral midpoint. It must not pull the
// root back to the old seam, except when deliberately pinned in world space.
clips[1].join={alignXY:true,alignYaw:true,duration:1,curve:'cubic',keys:[]};
run('rebuildLayout()');
const guide={id:'relative',at:6/11};
context.guide=guide;
run(`{
  const s=transitionFor(clips[1]), p=transitionPose(s,5);
  p.pos[2]+=.2;
  s.clip.join.keys.push(guide);editGuide(s,guide,p);
}`);
clips[0].end=2;run('rebuildLayout()');gap=run('transitionFor(clips[1])');
for(let i=0;i<gap.count;i++)near(pose(gap.start+i).pos.slice(0,2),[1,0]);
near(pose(gap.start+5).pos,[1,0,1.2]);
run(`{
  const s=transitionFor(clips[1]);
  editGuide(s,guide,transitionPose(s,5),true);
}`);
assert.equal(guide.anchor,null);
clips[0].end=5;run('rebuildLayout()');gap=run('transitionFor(clips[1])');
near(pose(gap.start+5).pos,[1,0,1.2]);
assert.equal(gap.from.pos[0],4);
console.log('PASS XY/yaw alignment, relative and pinned guides, curves, resizing/FPS, source preservation and legacy settings');
