import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { consumeMujocoContacts } from '../src/mujocoContact.js';
import { createTableModel, modelName, namedId } from './helpers/piper-table-model.mjs';

const replay = JSON.parse(readFileSync(new URL('../public/assets/piper-table/unboxing.json', import.meta.url)));

test('unboxing replay clears the carton, transfers onto three open hands, and ends on four', async () => {
  const { mujoco, model, data } = await createTableModel();
  try {
    const { frames, stages, fps, support } = replay;
    assert.equal(replay.nq, model.nq);
    assert.equal(stages.length, 7);
    const q = (joint) => model.jnt_qposadr[namedId(model, 'jnt', joint)];
    const jaw = [0, 1, 2, 3].map((arm) => q(`r${arm}_joint7`));
    const plush = q('toy_plush_free');
    const close = q('package_lid_hinge');
    const loaded = frames[support.releaseFrame];
    const carried = frames[Math.round(stages[3].start * fps)];
    const final = frames.at(-1);
    assert.ok(frames[0][plush + 2] < .90 && frames[0][close] === 0);
    assert.ok(carried[plush + 2] > 1.26 && carried[close] > 2);
    assert.ok(loaded[jaw[1]] < .006);
    assert.ok([0, 2, 3].every((arm) => loaded[jaw[arm]] > .01));
    assert.deepEqual(support.threeArmNormalLoadsN.map((force) => force > .05), [true, false, true, true]);
    assert.ok(support.finalNormalLoadsN.every((force) => force > .05));
    assert.ok(final[plush + 2] > 1.298 && Math.hypot(final[plush], final[plush + 1]) < .012);
    assert.ok(frames.slice(support.releaseFrame).every((frame) => frame[plush + 2] >= 1.250));
    assert.ok(jaw.every((addr) => final[addr] > .01 && final[addr] < .035));

    const bodies = Array.from(model.name_bodyadr, (address) => modelName(model, address));
    const armOf = (geom) => /^(r[0-3])_/.exec(bodies[model.geom_bodyid[geom]])?.[1];
    for (let i = 0; i < frames.length; i += 2) {
      data.qpos.set(frames[i]);
      mujoco.mj_forward(model, data);
      for (const contact of consumeMujocoContacts(data.contact, data.ncon)) {
        const first = armOf(contact.geom1), second = armOf(contact.geom2);
        if (!(first || second) || first === second) continue;
        assert.ok(contact.distance > -.0025, `Unexpected penetration at ${(i / fps).toFixed(2)} s`);
      }
    }
  } finally {
    data.delete();
    model.delete();
  }
});
