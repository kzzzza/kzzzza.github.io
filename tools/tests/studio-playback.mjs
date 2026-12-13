import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const html = await fs.readFile(new URL('../../source/_widgets/tools/studio.html', import.meta.url), 'utf8');
const start = html.indexOf('// Playback speed changes wall-clock');
const end = html.indexOf('let overlays,chart;', start);
assert.ok(start >= 0 && end > start);

function setup({ rate = 1, fps = 50, total = 10000, playing = true } = {}) {
  const input = { value: String(rate), get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); } };
  const button = { classList: { toggle() {} }, setAttribute() {} };
  const context = vm.createContext({
    playbackRate: rate, playFrame: 0, frameCarry: 0, lastTick: 0, playing,
    layout: { total }, fps: () => fps, now: 0,
    $: id => id === 'playbackRate' ? input : button,
    renderPose() {}, syncSelection() {}, updatePlayhead() {}, renderJointControls() {}, syncRootInputs() {},
    transform: { detach() {} }, rvText: text => text
  });
  context.performance = { now: () => context.now };
  vm.runInContext(html.slice(start, end), context);
  return {
    context, input,
    tick(time) { context.now = time; vm.runInContext('advancePlayback(now)', context); },
    set(value, time = context.now) { input.value = String(value); context.now = time; vm.runInContext('setPlaybackRate()', context); }
  };
}

for (const rate of [0.25, 0.5, 0.75, 1, 1.25, 2, 4, 8.25]) {
  const player = setup({ rate });
  player.tick(1000);
  assert.equal(player.context.playFrame, Math.floor(50 * rate), `${rate}× wall-clock playback`);
}

const player = setup({ fps: 30 });
player.tick(10);
player.set(0.25, 20); // The first 20 ms must use the previous 1× speed.
assert.ok(Math.abs(player.context.frameCarry - 0.6) < 1e-10);
player.tick(100);
assert.equal(player.context.playFrame, 1);
assert.ok(Math.abs(player.context.frameCarry - 0.2) < 1e-10, 'Keep fractional frames across speed changes');

const paused = setup({ playing: false });
for (const [entered, expected] of [[1.37, 1.25], [1.375, 1.5], [0, 0.25], [-2, 0.25], [64.25, 64.25], ['', 64.25], ['invalid', 64.25], [Infinity, 64.25], [1e100, 64.25]]) {
  paused.set(entered, 1000);
  assert.equal(paused.context.playbackRate, expected);
  assert.equal(paused.input.value, String(expected));
  assert.equal(paused.context.playFrame, 0, 'Changing speed must not start paused playback');
}
paused.context.playing = true;
paused.tick(2000);
assert.equal(paused.context.playFrame, 3212, 'A valid custom speed is used after resuming');

const looping = setup({ fps: 50, total: 300 });
vm.runInContext('loopRange={start:50,end:200};playFrame=190',looping.context);
looping.tick(500);
assert.equal(looping.context.playFrame,65);
looping.tick(7500);
assert.equal(looping.context.playFrame,115);
assert.equal(looping.context.playing,true);

const ending = setup({ rate: 4, total: 100 });
ending.tick(1000);
assert.equal(ending.context.playFrame, 99);
assert.equal(ending.context.playing, false);
ending.tick(2000);
assert.equal(ending.context.playFrame, 99, 'Fast playback must stop on the final frame');
console.log('PASS quarter-step playback speeds, elapsed-time switching, fractional frames, invalid inputs, paused state and final-frame stopping');
