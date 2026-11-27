import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {Ray,Vector3} from 'three';
import {createTableModel,namedId} from './helpers/piper-table-model.mjs';
import {consumeMujocoContacts} from '../src/mujocoContact.js';

function hitsMesh(name,origin,direction) {
  const text=readFileSync(new URL(`../public/assets/red-birdie/meshes/${name}.obj`,import.meta.url),'utf8');
  const vertices=[],faces=[];
  for(const line of text.split('\n')) {
    const row=line.trim().split(/\s+/);
    if(row[0]==='v')vertices.push(new Vector3(...row.slice(1,4).map(Number)));
    if(row[0]==='f')faces.push(row.slice(1).map(v=>Number(v.split('/')[0])-1));
  }
  const ray=new Ray(new Vector3(...origin),new Vector3(...direction)),point=new Vector3();
  return faces.some(face=>ray.intersectTriangle(vertices[face[0]],vertices[face[1]],vertices[face[2]],false,point));
}

test('finger opening, rear receiving cutout and cord perforations are actual missing geometry',()=>{
  assert.equal(hitsMesh('lid',[0,.185,.01],[0,0,-1]),false);
  assert.equal(hitsMesh('lid',[.035,.185,.01],[0,0,-1]),true);
  assert.equal(hitsMesh('back',[0,.11,.312],[0,-1,0]),false);
  assert.equal(hitsMesh('back',[.050,.11,.312],[0,-1,0]),true);
  assert.equal(hitsMesh('right',[.13,.05,.262],[-1,0,0]),false);
  assert.equal(hitsMesh('right',[.13,.06,.262],[-1,0,0]),true);
});

test('tongue contacts the receiving rim until folded inward, and cord loops bend while both ends remain tied',async()=>{
  const {mujoco,model,data}=await createTableModel();
  try {
    data.qpos.fill(0,0,32);
    const lid=namedId(model,'jnt','package_lid_hinge'),tab=namedId(model,'jnt','package_tab_hinge');
    const tongue=namedId(model,'geom','package_c_lid_tab');
    data.qpos[model.jnt_qposadr[lid]]=.025;
    mujoco.mj_forward(model,data);
    const contacts=()=>consumeMujocoContacts(data.contact,data.ncon).filter(c=>(c.geom1===tongue||c.geom2===tongue)&&c.distance<0);
    assert.ok(contacts().length>0, 'the seated tongue engages the rear rim instead of floating outside it');
    data.qpos[model.jnt_qposadr[tab]]=-.95;
    mujoco.mj_forward(model,data);
    assert.equal(contacts().length,0,'folding releases that physical contact');
    mujoco.mj_resetData(model,data);data.qpos.fill(0,0,32);
    for(let i=0;i<1000;i++)mujoco.mj_step(model,data);
    const point=name=>{
      const id=namedId(model,'site',name);return new Vector3(...data.site_xpos.slice(id*3,id*3+3));
    };
    const mid=point('package_rope_l_grasp');
    const body=namedId(model,'body','package_rope_l_05');
    for(let i=0;i<150;i++) {
      data.xfrc_applied[body*6]=-.025;
      data.xfrc_applied[body*6+2]=.01;
      mujoco.mj_step(model,data);
    }
    assert.ok(point('package_rope_l_grasp').distanceTo(mid)>.001,'a grasp force bends the handle');
    for(const side of ['l','r'])assert.ok(point(`package_rope_${side}_end`).distanceTo(point(`package_rope_${side}_anchor`))<.001,'cord endpoint stays tied to carton');
    data.xfrc_applied.fill(0);
    for(let i=0;i<500;i++)mujoco.mj_step(model,data);
    assert.ok(Array.from(data.qpos).every(Number.isFinite));
  }finally{data.delete();model.delete();}
});
