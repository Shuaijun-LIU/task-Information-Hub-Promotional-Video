import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('complete standalone PiPER model compiles with four arms, 28 actuators, and no initial penetrations', () => {
  const output = execFileSync(process.execPath, ['scripts/validate-mjcf.mjs'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8',
    env: { ...process.env, LIST_NAMES: '1', POSE_REPORT: '1', INITIAL_CONTACT_REPORT: '1', INITIAL_CONTACT_STRICT: '1' },
  });
  assert.match(output, /60 bodies, 448 geoms, 28 actuators, 102 qpos/);
  for (let index = 0; index < 4; index += 1) {
    assert.match(output, new RegExp(`r${index}_base_link`));
    assert.match(output, new RegExp(`r${index}_tcp`));
    assert.match(output, new RegExp(`instance ${index}: root=\\[[^\\]]+\\] tcp=\\[[^\\]]+\\]`));
  }
  for (const name of ['assembly_frame', 'cross_member', 'mounting_plate', 'fastener_4', 'manual_screwdriver', 'torque_driver', 'double_face_hammer']) {
    assert.ok(output.includes(name), `missing workcell body ${name}`);
  }
  assert.doesNotMatch(output, /null|NaN/);
  assert.match(output, /initial penetrating contacts: 0\//);
});

test('vendored PiPER model keeps its upstream license and local asset references', async () => {
  const base = new URL('../public/assets/piper-assembly1/', import.meta.url);
  const [scene, license] = await Promise.all([
    readFile(new URL('scene.xml', base), 'utf8'),
    readFile(new URL('robots/piper/LICENSE', base), 'utf8'),
  ]);
  assert.match(scene, /file="robots\/piper\/piper.xml"/);
  assert.doesNotMatch(scene, /https?:/);
  assert.match(license, /MIT License/);
});
