import assert from 'node:assert/strict';
import test from 'node:test';
import { createTableModel, namedId } from './helpers/piper-table-model.mjs';

test('Red Birdie starts inside an independent carton, opens physically, can be removed, and resets inside', async () => {
  const { mujoco, model, data } = await createTableModel();
  try {
    const box = namedId(model, 'body', 'package_box');
    const plush = namedId(model, 'body', 'toy_plush');
    const boxJoint = namedId(model, 'jnt', 'package_box_free');
    const plushJoint = namedId(model, 'jnt', 'toy_plush_free');
    const toyAddress = model.jnt_qposadr[plushJoint];
    const position = body => Array.from(data.xpos.slice(body*3,body*3+3));
    assert.equal(model.body_parentid[box], 0);
    assert.equal(model.body_parentid[plush], 0);
    assert.equal(model.jnt_type[boxJoint], 0);
    assert.equal(model.jnt_type[plushJoint], 0);
    assert.notEqual(model.jnt_qposadr[boxJoint], toyAddress);
    assert.ok(model.body_mass[box] > 0 && model.body_mass[plush] > 0);
    mujoco.mj_forward(model, data);
    const initialToy = position(plush);
    const initialBox = position(box);
    assert.ok(initialToy[2] > initialBox[2] && initialToy[2] < initialBox[2]+.01);
    assert.ok(Math.hypot(initialToy[0]-initialBox[0], initialToy[1]-initialBox[1]) < .02);
    for (let i=0;i<1000;i++) mujoco.mj_step(model,data);
    assert.ok(Math.abs(position(plush)[2] - initialToy[2]) < .002, 'packed toy stays upright on the inner floor');
    data.ctrl[28] = 1.91986;
    data.ctrl[29] = data.ctrl[30] = 1.5708;
    for (let i=0;i<2000;i++) mujoco.mj_step(model,data);
    const lid = namedId(model,'jnt','package_lid_hinge');
    assert.ok(data.qpos[model.jnt_qposadr[lid]] > 1.8, 'the actual lid hinge opens beyond 100 degrees');
    assert.ok(Math.abs(position(box)[2]-initialBox[2]) < .002);
    // Move the free toy out, then let dynamics settle it separately on the table.
    data.qpos[toyAddress] = .28;
    data.qpos[toyAddress+1] = -.04;
    data.qpos[toyAddress+2] = .93;
    data.qvel.fill(0);
    mujoco.mj_forward(model,data);
    for (let i=0;i<1000;i++) mujoco.mj_step(model,data);
    assert.ok(Math.abs(position(plush)[0]-.28) < .015);
    assert.ok(Math.abs(position(plush)[2]-.892) < .003);
    assert.ok(Math.abs(position(box)[0]-initialBox[0]) < .003, 'moving the toy does not move a welded package');
    assert.ok(Array.from(data.qpos).every(Number.isFinite));
    mujoco.mj_resetData(model,data);
    mujoco.mj_forward(model,data);
    assert.deepEqual(position(plush), initialToy);
    assert.deepEqual(position(box), initialBox);
    assert.equal(data.qpos[model.jnt_qposadr[lid]], 0);
  } finally { data.delete(); model.delete(); }
});
