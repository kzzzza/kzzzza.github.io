import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const read = p=>fs.readFile(new URL('../../source/'+p,import.meta.url),'utf8');
const moduleFrom = async p=>import('data:text/javascript;base64,'+Buffer.from(await read(p)).toString('base64'));
const THREE=await moduleFrom('assets/vendor/three-0.160.0/build/three.module.js');
const {createTrails,pointSampler,trailRange,sampleChunk,simplify}=await moduleFrom('assets/studio/trails.js');

const start={kind:'clip',start:0,count:1000};
const join={kind:'transition',start:1000,count:50};
const end={kind:'clip',start:1050,count:500};
const layout={segments:[start,join,end],total:1550};
function bounds(segment,frame,mode,seconds=2,project=layout){
  const r=trailRange(project,segment,frame,50,mode,seconds);
  return [r.first,r.last];
}
assert.deepEqual(bounds(start,0,'local'),[0,100]);
assert.deepEqual(bounds(start,999,'local'),[899,1099]);
assert.deepEqual(bounds(join,1024,'local',.5),[999,1049]);
assert.deepEqual(bounds(end,1549,'local',10),[1049,1549]);
assert.deepEqual(bounds(end,1549,'clip'),[1050,1549]);
assert.deepEqual(bounds(join,1024,'transition'),[950,1099]);
assert.deepEqual(bounds(start,5,'transition'),[950,1099]);
assert.deepEqual(bounds(start,300,'transition',2,{segments:[start],total:1000}),[200,400]);

const root={id:'root',sample:pointSampler(THREE,{},null),color:new THREE.Color(0xe6a125)};
const reversal=i=>({pos:[.012*Math.min(i,82-i),.035*Math.sin(i*.08),0]});
const raw=sampleChunk(THREE,[root],reversal,0,82,50,false,false);
const full=sampleChunk(THREE,[root],reversal,0,82,50,false,true);
const smooth=sampleChunk(THREE,[root],reversal,0,82,50,true,false);
assert.equal(raw.positions.length,82*6);
assert.equal(smooth.positions.length,4*raw.positions.length);
assert.ok(full.positions.length<raw.positions.length&&full.positions.includes(.012*41));
for(let i=0;i<82;i++)assert.deepEqual(smooth.positions.slice(i*24,i*24+3),reversal(i).pos);
const simplified=simplify(Array.from({length:83},(_,frame)=>({frame,...root.sample(reversal(frame))})));
for(let i=1;i<simplified.length;i++){
  const a=simplified[i-1],b=simplified[i];
  for(let f=a.frame+1;f<b.frame;f++){
    const predicted=new THREE.Vector3().copy(a).lerp(b,(f-a.frame)/(b.frame-a.frame));
    assert.ok(predicted.distanceTo(root.sample(reversal(f)))<=.005);
  }
}
const jumps=i=>({pos:[i*.005+(i>=15?1.04:0)+(i>=16?.69:0),0,0]});
for(const smooth of [true,false])for(const adaptive of [true,false]){
  const data=sampleChunk(THREE,[root],jumps,0,50,50,smooth,adaptive);
  assert.deepEqual(data.gaps.map(g=>g.frame),[15,16]);
  for(let i=0;i<data.samples.length;i+=4){
    assert.ok(data.samples[i+2]<=14||data.samples[i]>=16,'No segment or spline crosses a jump');
  }
}

// Compare the lightweight sampler against the real G1 transform hierarchy,
// including multiple rotated joints, foot offsets and clamped joint angles.
const html=await read('_widgets/tools/studio.html');
const meta=JSON.parse(html.match(/<script id="robotMeta"[^>]*>([\s\S]*?)<\/script>/)[1]);
const context=vm.createContext({THREE,STLLoader:class{},ColladaLoader:class{},rvText:s=>s});
const RV=vm.runInContext(html.slice(html.indexOf('const RV = (() => {'),html.indexOf('const $ = id =>'))+'\nRV',context);
const model=RV.builtinModel({...meta,visuals:[]});
const rig=await RV.createRig(model,new Map());
const pose={pos:[1,-2,.8],quat:new THREE.Quaternion().setFromEuler(new THREE.Euler(.2,.3,-.6)).toArray(),
  dof:model.joints.map((_,i)=>1.5*Math.cos(.8*i))};
rig.setRoot(pose.pos,pose.quat);
model.joints.forEach((j,i)=>rig.setJoint(j.name,pose.dof[i]));
rig.rootGroup.updateMatrixWorld(true);
for(const link of ['left_wrist_yaw_link','right_wrist_yaw_link','left_ankle_roll_link','right_ankle_roll_link']){
  const offset=new THREE.Vector3(.015,0,-.03);
  const expected=offset.clone().applyMatrix4(rig.linkGroups.get(link).matrixWorld);
  const sample=pointSampler(THREE,model,link,offset);
  assert.ok(sample(pose).distanceTo(expected)<1e-6,link);
  const before=rig.linkGroups.get(link).matrixWorld.clone();
  sample({...pose,dof:pose.dof.map(v=>-v)});
  assert.ok(before.equals(rig.linkGroups.get(link).matrixWorld));
}

// A moving window reuses overlapping geometry. No pending frame may
// repopulate hidden trails or leave buffers attached to the scene.
let next=0,calls=0;
const queue=new Map();
globalThis.requestAnimationFrame=cb=>{queue.set(++next,cb);return next};
globalThis.cancelAnimationFrame=id=>queue.delete(id);
const drain=()=>{while(queue.size){const [id,cb]=queue.entries().next().value;queue.delete(id);cb()}};
const host=new THREE.Group();
let breaks=[];
const trails=createTrails(THREE,host,[root],gaps=>{breaks=gaps});
const opts={mode:'local',seconds:2,enabled:['root'],smooth:false};
const params={layout,segment:start,frame:230,rate:50,options:opts,
  poseAt:f=>{calls++;return {pos:[f*.005+(f>=192?1:0),0,0]}}};
trails.update(params);drain();
const initial=calls;
assert.deepEqual(breaks.map(b=>b.frame),[192]);
trails.update({...params,frame:231});drain();
assert.equal(calls,initial);
trails.update({...params,frame:300});drain();
assert.equal(breaks.length,0);
assert.ok(calls-initial<=193);
const displayed=host.children.find(o=>o.isMesh);
assert.deepEqual(displayed.material.uniforms.windowFrames.value.toArray(),[200,400,300,100]);
trails.update({...params,frame:230,layout:{...layout}});drain();
assert.ok(calls>initial+193);
trails.update({...params,options:{...opts,enabled:[]}});drain();
assert.equal(host.children.filter(o=>o.visible).length,0);
trails.dispose();drain();assert.equal(host.children.length,0);
console.log('PASS local/clip/transition trails, turns, jump boundaries, smoothing, G1 kinematics and moving-window reuse');
