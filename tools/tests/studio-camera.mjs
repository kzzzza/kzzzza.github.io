import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '../..');
// Load the same self-contained Three.js module that the published tool uses.
const threeSource = await fs.readFile(path.join(root, 'source/assets/vendor/three-0.160.0/build/three.module.js'), 'utf8');
const THREE = await import('data:text/javascript;base64,' + Buffer.from(threeSource).toString('base64'));
const html = await fs.readFile(path.join(root, 'source/_widgets/tools/studio.html'), 'utf8');
const start = html.indexOf('// Camera modes move the view only;');
const end = html.indexOf('function activateModel(', start);
assert.ok(start >= 0 && end > start);
const code = html.slice(start, end);
const close = (actual, expected, message) => assert.ok(actual.distanceTo(expected) < 1e-8, message);

function setup(aspect, empty = false) {
  const group = new THREE.Group();
  group.position.set(140, -80, 3);
  group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.6);
  if (!empty) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 1.7));
    mesh.position.set(0.2, 0.1, 0.4);
    group.add(mesh);
  }
  group.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(48, aspect, 0.01, 300);
  camera.up.set(0, 0, 1);
  const orbit = {
    target: new THREE.Vector3(), enableDamping: true,
    update() { camera.lookAt(this.target); camera.updateMatrixWorld(true); }
  };
  const mode = { value: 'follow' }, transform = { dragging: false };
  const context = vm.createContext({
    THREE, rig: { rootGroup: group }, camera, orbit, transform,
    cameraView: { lastRoot: new THREE.Vector3(), hasRoot: false, autoFrame: true },
    $: () => mode
  });
  vm.runInContext(code, context);
  return { group, camera, orbit, mode, transform, run: expression => vm.runInContext(expression, context) };
}

for (const aspect of [0.5, 1, 2.4]) {
  const { group, camera, orbit, run } = setup(aspect);
  const original = JSON.stringify(group.toJSON());
  run('focusModel()');
  const box = run('robotViewBounds()'), center = box.getCenter(new THREE.Vector3());
  close(center.clone().project(camera), new THREE.Vector3(0, 0, center.clone().project(camera).z), 'The robot must be centered');
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    const p = new THREE.Vector3(x, y, z).project(camera);
    assert.ok(Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9 && p.z > -1 && p.z < 1, 'The full robot must fit with a margin');
  }
  assert.equal(JSON.stringify(group.toJSON()), original, 'Framing must preserve model coordinates');
  close(orbit.target, center);
}
setup(1, true).run('focusModel()');

const { group, camera, orbit, mode, transform, run } = setup(1.6);
run('focusModel()');
// A custom pan and viewing angle must survive following and mode switches.
camera.position.add(new THREE.Vector3(0.5, 0.3, 0.2));
orbit.target.add(new THREE.Vector3(0.1, 0.2, 0.1));
orbit.update();
const offset = camera.position.clone().sub(orbit.target);
let oldCamera = camera.position.clone(), oldTarget = orbit.target.clone();
const delta = new THREE.Vector3(12, -40, 6);
group.position.add(delta);run('updateCameraFollow()');
close(camera.position, oldCamera.add(delta), 'Follow must translate the camera with the robot');
close(orbit.target, oldTarget.add(delta));
close(camera.position.clone().sub(orbit.target), offset, 'Follow must preserve angle and distance');

mode.value = 'fixed';run('setCameraMode()');
oldCamera = camera.position.clone();oldTarget = orbit.target.clone();
group.position.add(delta);run('updateCameraFollow()');
close(camera.position, oldCamera, 'Fixed mode must keep the camera in place');
close(orbit.target, oldTarget);
mode.value = 'follow';run('setCameraMode()');
close(orbit.target, run('robotViewBounds().getCenter(new THREE.Vector3())'), 'Enabling follow must recenter the current robot');
close(camera.position.clone().sub(orbit.target), offset, 'Switching modes must preserve the viewing angle and distance');

transform.dragging = true;oldCamera = camera.position.clone();
group.position.add(delta);run('updateCameraFollow()');
close(camera.position, oldCamera, 'The camera must stay still while dragging the root gizmo');
transform.dragging = false;run('updateCameraFollow()');
close(camera.position, oldCamera, 'Ending a gizmo drag must not cause a camera jump');
console.log('PASS centered framing across aspect ratios, distant roots, fixed/follow modes, preserved viewing offsets and root gizmo drags');
