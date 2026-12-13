import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const html = await fs.readFile(new URL('../../source/_widgets/tools/studio.html', import.meta.url), 'utf8');
const motion = await fs.readFile(new URL('../../source/assets/studio/motion.js', import.meta.url), 'utf8');
const { derivative, angularVelocity, transitionMetrics } = await import('data:text/javascript;base64,' + Buffer.from(motion).toString('base64'));
const between = (a,b) => {
  const start = html.indexOf(a), end = html.indexOf(b,start+1);
  assert.ok(start>0 && end>start,a);
  return html.slice(start,end);
};
const el = new Map();
function $(id) {
  if (!el.has(id)) el.set(id, {dataset:{}, classList:{toggle(){}}, value:0});
  return el.get(id);
}
const source = {id:'source', motion:{frames:200,fps:50}};
const context = vm.createContext({
  $, status(){}, uid:()=> 'test', sourceFiles:[source],
  clips:[{id:'a',sourceId:source.id,motion:source.motion,start:0,end:200,_frames:200,_start:0,
    keys:[{id:'k1',frame:1},{id:'k2',frame:2}],join:{keys:[]}}],
  layout:{total:200}, selectedClipId:'a',selectedRegion:'clip',selectedKeyId:null,playFrame:0,
  outputRate:50,loopRange:null,rvText:k=>k,clearTimeout(){},revealFrame(){},setPlay(){},
  seek(){},selectKey(){},renderInspector(){},scheduleDraft(){}
});
const run = script=>vm.runInContext(script,context);
run('const fps=()=>outputRate;'+between('function selectedClip(){','function sampleMotion(')
  +between('// History keeps source references.', 'function scheduleDraft(){')
  +between('function updateTrim(){','function splitClip(){')
  +between('function removeClip(){','function insertTransition(){')
  +between('function frameFromClientX(', 'function download(')
  + `
    function rebuildLayout(){
      for(const clip of clips)clip._frames=Math.round((clip.end-clip.start)*fps()/clip.motion.fps);
      layout.total=clips[0]?._frames||0;
    }
    function rebuild(){rebuildLayout();recordEdit()}
    startHistory();
  `);
const original=run('editState()');
run('outputRate=25;rebuild()');
assert.deepEqual([...run('visibleKeys(clips[0]).map(k=>keyOutputFrame(clips[0],k))')],[1,1]);
run('outputRate=50;rebuild()');
assert.equal(run('editState()'),original);
$('trimStart').value=5;$('trimEnd').value=200;
run('updateTrim()');
assert.equal(run('visibleKeys(clips[0]).length'),0);
assert.equal(run('JSON.parse(editState()).clips[0].keys.length'),2);
$('trimStart').value=0;run('updateTrim()');
assert.equal(run('editState()'),original);
run("selectedKeyId='k2';deleteKey()");
assert.equal(run('clips.length'),1);
assert.equal(run('clips[0].keys.length'),1);
run('replay(undoStack,redoStack)');
assert.equal(run('editState()'),original);
run('replay(redoStack,undoStack)');
assert.equal(run('clips[0].keys.length'),1);
run('gesture=true;clips[0].keys[0].frame=5;recordEdit();clips[0].keys[0].frame=8;recordEdit();gesture=false');
run('replay(undoStack,redoStack)');
assert.equal(run('clips[0].keys[0].frame'),1,'A continuous gesture is one edit');
run("clips[0].join={duration:1,keys:[{id:'guide'}]};selectedRegion='transition';removeClip()");
assert.equal(run('clips[0].join.keys.length'),0);
$('track').getBoundingClientRect=()=>({left:100});
context.layout={total:200,visual:[{start:0,width:200,segment:{start:0,count:100}},
  {start:222,width:200,segment:{start:100,count:100}}]};
assert.equal(run('frameFromClientX(306)'),99);
assert.equal(run('frameFromClientX(320)'),100);
assert.equal(run('frameFromClientX(900)'),199);

assert.deepEqual([...derivative([1,4,3,3,7,2],2,10)],[20,-10,30,-10,40,-10]);
assert.deepEqual([...derivative([42],1,50)],[0]);
const q=[1,0,0,0,-Math.SQRT1_2,0,0,-Math.SQRT1_2,0,0,0,1];
const omega=angularVelocity(q,1,2);
for(let f=0;f<3;f++){
  assert.ok(Math.abs(omega[f*3+2]-Math.PI)<1e-6,'Antipodal quaternion must preserve angular speed');
  assert.equal(omega[f*3],0);
}
const stats=transitionMetrics(0,2,i=>({pos:[0,i===1?3.5:0,1],dof:[i===1?1:0]}),
  [{type:'hinge',limited:true,lower:-.5,upper:.5}],50);
assert.deepEqual(stats,{peak:3.5,path:7,speed:175,angle:1,violations:1});
console.log('PASS non-destructive trim and sampling, history, deletion, gap seeking, derivatives and transition metrics');
