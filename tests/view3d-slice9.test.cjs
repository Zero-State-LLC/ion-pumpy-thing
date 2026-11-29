// Slice 9 of the visual audit (docs/VISUAL-AUDIT.md, issue #108):
// 1. New Meshy 7.1 (2k Ultra) assets/vacuum-gauge.glb tee-mounted atop Ignite's pipe union.
// 2. New Meshy 7.1 (2k Ultra) assets/injector-port.glb mounted radially (4x) around Fuel's
//    reactor-vessel.glb ConFlat bulkhead in the lab look.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file));
const view3d = read('view3d.js').toString('utf8').replace(/\r\n/g, '\n');
const html = read('index.html').toString('utf8');

function gltf(file) {
  const b = read(file);
  assert.equal(b.toString('ascii', 0, 4), 'glTF', `${file} magic`);
  const length = b.readUInt32LE(12);
  assert.equal(b.toString('ascii', 16, 20), 'JSON', `${file} JSON chunk`);
  return { b, j: JSON.parse(b.toString('utf8', 20, 20 + length)), length };
}

function checkProp(file, nodeName, expectedHeight) {
  const { b, j } = gltf(file);
  assert.ok(b.length <= 1024 * 1024, `${file} <= 1 MB (${b.length} B)`);
  for (const key of ['images', 'textures', 'materials', 'samplers', 'extensionsUsed']) {
    assert.equal(j[key], undefined, `${file} has no ${key}`);
  }
  assert.deepEqual(j.nodes.map(n => n.name), [nodeName], `${file} node name`);
  for (const key of ['matrix', 'rotation', 'scale', 'translation']) {
    assert.equal(j.nodes[0][key], undefined, `${file} baked in place`);
  }
  assert.equal(j.nodes[0].extras.height, expectedHeight, `${file} height extra`);
  const [prim] = j.meshes[0].primitives;
  assert.ok(prim.attributes.NORMAL !== undefined, `${file} has smooth normals`);
  const tris = j.accessors[prim.indices].count / 3;
  assert.ok(tris > 1000 && tris <= 15000, `${file} triangle budget (${tris})`);
  const pos = j.accessors[prim.attributes.POSITION];
  assert.ok(Math.abs(pos.min[1]) < 1e-4, `${file} origin sits at base (minY=${pos.min[1]})`);
  assert.ok(Math.abs((pos.max[1] - pos.min[1]) - expectedHeight) < 1e-3, `${file} normalized height`);
  assert.ok(Math.abs(pos.max[0] + pos.min[0]) < 1e-3, `${file} centred along X`);
}

test('assets/vacuum-gauge.glb is an untextured Meshy 7.1 dial gauge with base origin and 0.12 m height', () => {
  checkProp('assets/vacuum-gauge.glb', 'gauge', 0.12);
});

test('assets/injector-port.glb is an untextured Meshy 7.1 radial injector port with base origin and 0.5 m height', () => {
  checkProp('assets/injector-port.glb', 'injector', 0.5);
});

test('index.html passes vacuumGauge and injectorPort to IonView3D.start and view3d.js renders both in lab look', () => {
  const startCall = html.match(/IonView3D\.start\([\s\S]*?props:\s*\{([^}]*)\}/);
  assert.ok(startCall, 'index.html passes props to IonView3D.start');
  assert.match(startCall[1], /vacuumGauge:\s*'assets\/vacuum-gauge\.glb'/, 'index.html passes vacuumGauge');
  assert.match(startCall[1], /injectorPort:\s*'assets\/injector-port\.glb'/, 'index.html passes injectorPort');
  assert.match(view3d, /vacuumGauge/, 'view3d.js loads vacuumGauge');
  assert.match(view3d, /injectorPort/, 'view3d.js loads injectorPort');
  const pipeEntry = view3d.match(/\n    pipe\(e\) \{[\s\S]*?\n    \}/);
  assert.match(pipeEntry[0], /vacuumGauge\.geometry/, 'pipe mounts vacuum-gauge.glb atop Ignite pipe union in lab look');
  const reactorWall = view3d.match(/\n    'reactor wall'\(e\) \{[\s\S]*?\n    \}/);
  assert.match(reactorWall[0], /injectorPort\.geometry/, 'reactor wall mounts radial injector-port.glb hardware in lab look');
});
