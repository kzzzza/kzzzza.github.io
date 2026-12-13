import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const root = path.resolve(import.meta.dirname, '../..');
const require = createRequire(import.meta.url);
const JSZip = require(path.join(root, 'source/assets/vendor/jszip-3.10.1/jszip.min.js'));
const html = await fs.readFile(path.join(root, 'source/_widgets/tools/studio.html'), 'utf8');
const meta = JSON.parse(html.match(/<script id="robotMeta"[^>]*>([\s\S]*?)<\/script>/)[1]);
const rvStart = html.indexOf('const RV = (() => {');
const rvEnd = html.indexOf('\nconst $ = id =>', rvStart);
const assetsStart = html.indexOf('async function modelAssetsForProject(){');
const assetsEnd = html.indexOf('async function saveProject(){', assetsStart);
const readStart = html.indexOf('async function projectModelFiles(');
const readEnd = html.indexOf('async function restoreProject(', readStart);
assert.ok(rvStart >= 0 && assetsStart >= 0 && readStart >= 0);
const enabled = { checked: true }, license = { textContent: 'BSD 3-Clause License\nUnitree Robotics test license' };
const files = new Map([...new Set(meta.visuals.map(v => v.mesh + '.stl'))].map((name, i) => [name, Uint8Array.from([i, 3, 7])]));
const context = vm.createContext({
  TextEncoder, TextDecoder, Uint8Array, g1Meta: meta, model: null, modelFiles: files,
  $: id => id === 'packModel' ? enabled : license, rvText: key => key
});
vm.runInContext(html.slice(rvStart, rvEnd) + '\n' + html.slice(assetsStart, assetsEnd) + '\n' + html.slice(readStart, readEnd), context);
vm.runInContext('model=RV.builtinModel(g1Meta)', context);
// A filename and a joint count alone do not establish model compatibility.
const compatibleStart=html.indexOf('const g1AlternateZ=');
const compatibleEnd=html.indexOf('function activateModel(', compatibleStart);
const reference=context.model;
Object.assign(context,{
  g1Reference:reference, g1Joints:reference.joints.map(j=>j.name),
  sameNames:(a,b)=>a.length===b.length&&a.every(v=>b.includes(v))
});
vm.runInContext(html.slice(compatibleStart,compatibleEnd),context);
const variant=structuredClone(reference);
context.variant=variant;
const fits=()=>vm.runInContext('isG1Compatible(variant)',context);
assert.equal(fits(),true);
for(const [child,z] of Object.entries({waist_roll_link:.035,torso_link:.019,left_shoulder_pitch_link:.23778,right_shoulder_pitch_link:.23778})){
  variant.edges.find(e=>e.child===child).pos[2]=z;
}
assert.equal(fits(),true);
const edge=variant.edges[0],axis=edge.joints[0].axis;
edge.joints[0].axis=axis.map(v=>-v);
assert.equal(fits(),false);
edge.joints[0].axis=axis;
edge.parent='wrong_parent';
assert.equal(fits(),false);
const original = [...files].map(([name, bytes]) => [name, [...bytes]]);
const assets = await vm.runInContext('modelAssetsForProject()', context);
const configPath = vm.runInContext('model.configPath', context);
const descriptor = JSON.parse(new TextDecoder().decode(assets.get(configPath)));
assert.equal(descriptor.schema, 'robotvis.builtin-model.v1');
assert.equal(descriptor.id, 'builtin-g1-29dof');assert.deepEqual(descriptor.meta, meta);
assert.equal(descriptor.checksum, vm.runInContext('RV.checksum(JSON.stringify(g1Meta))', context));
assert.equal(assets.size, files.size + 2, 'Include descriptor, every referenced STL and license');
for (const [name, bytes] of files) assert.equal(assets.get(name), bytes, name);
assert.equal(new TextDecoder().decode(assets.get('LICENSE.txt')), license.textContent);
assert.deepEqual([...files].map(([name, bytes]) => [name, [...bytes]]), original, 'Packing must not mutate loaded files');

const zip = new JSZip();for (const [name, bytes] of assets) zip.file('model/' + name, bytes);
context.zip = zip;context.manifest = { modelAssets: [...assets.keys()] };
const recovered = await vm.runInContext('projectModelFiles(manifest,zip)', context);
for (const [name, bytes] of assets) assert.deepEqual(recovered.get(name), bytes);
// A package may contain a complete robot but a missing motion. The old
// project must stay live even though the new descriptor passed validation.
const restoreEnd = html.indexOf('async function openProject(', readEnd);
const current = [{id:'working', end:420}];
Object.assign(context,{
  clips:current,modelFiles:files,sourceFiles:[{id:'original'}],
  busy(){},g1Bodies:meta.bodies.map(b=>b.name),
  incomplete:{manifest:{schema:'robotvis.project.v1',outputFps:50,model:{type:'builtin'},
    configPath,modelAssets:[...assets.keys()],sources:[{id:'motion',path:'turn.npz',entry:'motions/0.npz'}],
    clips:[{id:'new',sourceId:'motion'}]},zip}
});
vm.runInContext(html.slice(readEnd,restoreEnd),context);
const liveRobot=context.model;
await assert.rejects(vm.runInContext('restoreProject(incomplete)',context),/工程缺少动作/);
assert.equal(context.model,liveRobot);
assert.equal(context.modelFiles,files);
assert.equal(context.clips,current);
assert.equal(context.clips[0].end,420);
assert.equal(context.sourceFiles[0].id,'original');
zip.remove('model/' + files.keys().next().value);
await assert.rejects(vm.runInContext('projectModelFiles(manifest,zip)', context), /工程缺少模型资源/);
enabled.checked = false;
assert.equal((await vm.runInContext('modelAssetsForProject()', context)).size, 0);

enabled.checked = true;
context.model = { format: 'urdf', configPath: 'arm/arm.urdf', links: new Map([['base', { visuals: [{ geometry: { kind: 'mesh', file: 'meshes/base.stl' } }] }]]) };
context.modelFiles = new Map([
  ['arm/arm.urdf', new TextEncoder().encode('<robot name="arm"/>')],
  ['arm/meshes/base.stl', Uint8Array.from([1, 2, 3])],
  ['unused.stl', Uint8Array.from([9])]
]);
const external = await vm.runInContext('modelAssetsForProject()', context);
assert.deepEqual([...external.keys()].sort(), ['arm/arm.urdf', 'arm/meshes/base.stl']);
console.log('PASS built-in descriptor, all mesh assets, license, checkbox behavior, model-file recovery and external model dependencies');
