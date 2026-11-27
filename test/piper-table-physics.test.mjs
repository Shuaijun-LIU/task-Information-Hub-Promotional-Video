import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Euler, Matrix4, Vector3 } from 'three';
import { createTableModel, modelName, namedId } from './helpers/piper-table-model.mjs';
import { PIPER_TABLE_LAYOUT } from '../src/piperTableLayout.js';

const reference = JSON.parse(readFileSync(new URL('./fixtures/piper-official-kinematics.json', import.meta.url)));

test('Scene 2 reuses the floor and supports four arms on the compact table, with official zero and stable dynamics', async () => {
  const { mujoco, model, data } = await createTableModel();
  try {
    assert.equal(model.nbody, 66);
    assert.equal(model.nq, 130);
    assert.equal(model.nu, 32);
    const names = Array.from({ length: model.nbody }, (_, i) => modelName(model, model.name_bodyadr[i]));
    assert.ok(names.every((name) => name === 'world' || ['green_table', 'assembly_platform', 'platform_inset', 'package_box', 'package_lid', 'package_tuck_tab', 'package_flap_left', 'package_flap_right', 'toy_plush'].includes(name) || /^package_rope_[lr]_\d+$/.test(name) || /^r[0-3]_(base_link|link[1-8])$/.test(name)));
    const floorTop = namedId(model, 'body', 'platform_inset');
    assert.ok(Math.abs(model.body_pos[floorTop * 3 + 2] + 0.006 - PIPER_TABLE_LAYOUT.floorHeight) < 1e-12);
    const top = namedId(model, 'geom', 'table_top');
    assert.equal(model.geom_size[top * 3] * 2, 1.2);
    const leg = namedId(model, 'geom', 'table_leg_sw');
    assert.notEqual(model.geom_matid[top], model.geom_matid[leg], 'green coating and silver frame use separate materials');
    let maximumPositionError = 0;
    for (const q of [[0, 0, 0, 0, 0, 0], [0.3, 0.45, -0.7, 0.2, 0.25, -0.5]]) {
      for (let arm = 0; arm < 4; arm += 1) {
        const mount = PIPER_TABLE_LAYOUT.mounts[arm];
        const transform = new Matrix4().makeRotationZ(mount.yaw * Math.PI / 180).setPosition(...mount.position);
        for (let i = 0; i < 6; i += 1) {
          const id = namedId(model, 'jnt', `r${arm}_joint${i + 1}`);
          data.qpos[model.jnt_qposadr[id]] = q[i];
        }
        mujoco.mj_forward(model, data);
        for (let i = 0; i < 6; i += 1) {
          const joint = reference.joints[i];
          const origin = new Matrix4().makeRotationFromEuler(new Euler(...joint.rpy, 'ZYX')).setPosition(...joint.origin);
          transform.multiply(origin);
          const expectedPosition = new Vector3().setFromMatrixPosition(transform);
          const expectedAxis = new Vector3(...joint.axis).transformDirection(transform);
          const id = namedId(model, 'jnt', `r${arm}_joint${i + 1}`);
          assert.deepEqual(Array.from(model.jnt_range.slice(id * 2, id * 2 + 2)), joint.range);
          const actualPosition = new Vector3(...data.xanchor.slice(id * 3, id * 3 + 3));
          const actualAxis = new Vector3(...data.xaxis.slice(id * 3, id * 3 + 3));
          const error = expectedPosition.distanceTo(actualPosition);
          maximumPositionError = Math.max(maximumPositionError, error);
          assert.ok(error < 0.0002, `Arm ${arm + 1}/${joint.name} origin differs from official URDF by ${error} m`);
          assert.ok(expectedAxis.dot(actualAxis) > 0.999999, `${joint.name} axis direction differs from official URDF`);
          transform.multiply(new Matrix4().makeRotationZ(q[i]));
        }
      }
    }
    console.log(`Official URDF FK maximum joint-origin difference: ${(maximumPositionError * 1000).toFixed(4)} mm`);
    mujoco.mj_resetData(model, data);
    data.qpos.fill(0, 0, 32);
    data.ctrl.fill(0);
    mujoco.mj_forward(model, data);
    assert.ok(Array.from(data.actuator_length).every((value) => Math.abs(value) < 1e-10), 'zero controls represent zero joint coordinates');
    for (let i = 0; i < 500; i += 1) mujoco.mj_step(model, data);
    assert.ok(Array.from(data.qpos).every(Number.isFinite));
    assert.ok(Math.max(...Array.from(data.qpos.slice(0,32), Math.abs)) < 0.003, 'folded zero holds after one simulated second');
    data.ctrl[6] = 0.035;
    for (let i = 0; i < 500; i += 1) mujoco.mj_step(model, data);
    const left = namedId(model, 'jnt', 'r0_joint7');
    const right = namedId(model, 'jnt', 'r0_joint8');
    const qLeft = data.qpos[model.jnt_qposadr[left]], qRight = data.qpos[model.jnt_qposadr[right]];
    assert.ok(qLeft > 0.025, 'gripper opens physically');
    assert.ok(Math.abs(qLeft + qRight) < 0.001, 'fingers remain mechanically coupled');
  } finally {
    data.delete();
    model.delete();
  }
});
