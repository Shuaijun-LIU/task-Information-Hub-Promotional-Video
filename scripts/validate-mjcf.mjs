import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import loadMujoco from 'mujoco-js';

import { PIPER_ASSEMBLY1_LAYOUT } from '../src/piperAssemblyLayout.js';
import { PIPER_TABLE_LAYOUT } from '../src/piperTableLayout.js';

const sceneKey = process.argv[2] ?? 'piperAssembly1';
if (!['piperAssembly1', 'piperTable'].includes(sceneKey)) throw new Error(`Unknown scene: ${sceneKey}`);
const assetDirectory = sceneKey === 'piperTable' ? 'public/assets' : 'public/assets/piper-assembly1';
const definition = sceneKey === 'piperTable'
  ? { layout: PIPER_TABLE_LAYOUT, sceneFile: 'piper-table/scene.xml' }
  : { layout: PIPER_ASSEMBLY1_LAYOUT, sceneFile: 'scene.xml' };

const mujoco = await loadMujoco({ printErr: (message) => console.error(`MuJoCo: ${message}`) });
try {
  mujoco.FS.mkdir('/working');
} catch {
  // Reusing a mounted module is safe for this single-process validator.
}

function ensureDirectory(filePath) {
  const parts = dirname(filePath).split('/').filter(Boolean);
  let current = '';
  for (const part of parts) {
    current += `/${part}`;
    try {
      mujoco.FS.mkdir(current);
    } catch {
      // Directory already exists.
    }
  }
}

function listFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

function sceneObjectToXml(object) {
  const joint = object.freejoint ? '<freejoint/>' : '';
  const position = object.position.map((value) => value.toFixed(3)).join(' ');
  const size = object.size.map((value) => value.toFixed(3)).join(' ');
  const mass = object.mass ? ` mass="${object.mass}"` : '';
  const friction = object.friction ? ` friction="${object.friction}"` : '';
  const solref = object.solref ? ` solref="${object.solref}"` : '';
  const solimp = object.solimp ? ` solimp="${object.solimp}"` : '';
  const condim = object.condim ? ` condim="${object.condim}"` : '';
  return `<body name="${object.name}" pos="${position}">${joint}<geom type="${object.type}" size="${size}" rgba="${object.rgba.join(' ')}" contype="1" conaffinity="1"${mass}${friction}${solref}${solimp}${condim}/></body>`;
}

for (const sourcePath of listFiles(assetDirectory)) {
  const fileName = relative(assetDirectory, sourcePath);
  let contents = readFileSync(sourcePath);

  if (fileName.endsWith('.xml')) {
    let text = contents.toString();
    for (const patch of definition.layout.xmlPatches) {
      if (fileName === patch.target || fileName.endsWith(`/${patch.target}`)) {
        if (patch.replace) {
          const [from, to] = patch.replace;
          if (!text.includes(from)) {
            throw new Error(`Patch pattern missing in ${fileName}: ${from.slice(0, 80)}`);
          }
          text = text.replace(from, to);
        }
        if (patch.inject && patch.injectAfter) {
          const start = text.indexOf(patch.injectAfter);
          const tagEnd = text.indexOf('>', start + patch.injectAfter.length);
          if (start === -1 || tagEnd === -1) {
            throw new Error(`Patch injection anchor missing in ${fileName}: ${patch.injectAfter}`);
          }
          text = text.slice(0, tagEnd + 1) + patch.inject + text.slice(tagEnd + 1);
        }
      }
    }

    if (process.env.STRIP_CONTACT === '1') {
      text = text.replace(/\s*<contact>[\s\S]*?<\/contact>/, '');
    }
    if (fileName === definition.sceneFile) {
      const objects = definition.layout.sceneObjects.map(sceneObjectToXml).join('');
      text = text.replace('</worldbody>', objects + '</worldbody>');
    }
    contents = text;
  }

  const destination = `/working/${fileName}`;
  ensureDirectory(destination);
  mujoco.FS.writeFile(destination, contents);
}

console.log(`MuJoCo ${mujoco.mj_versionString()}`);
const model = mujoco.MjModel.loadFromXML(`/working/${definition.sceneFile}`);
console.log(
  `${sceneKey}: ${model.nbody} bodies, ${model.ngeom} geoms, ${model.nu} actuators, ${model.nq} qpos`,
);
const getName = (address) => {
  let name = '';
  for (let index = address; model.names[index] !== 0; index += 1) {
    name += String.fromCharCode(model.names[index]);
  }
  return name;
};
const findNamedIndex = (count, addresses, name) =>
  Array.from({ length: count }, (_, index) => index).find(
    (index) => getName(addresses[index]) === name,
  );
if (process.env.LIST_NAMES === '1') {
  console.log(
    'bodies:',
    Array.from({ length: model.nbody }, (_, index) => getName(model.name_bodyadr[index])).join(', '),
  );
  console.log(
    'actuators:',
    Array.from({ length: model.nu }, (_, index) => getName(model.name_actuatoradr[index])).join(', '),
  );
  console.log(
    'sites:',
    Array.from({ length: model.nsite }, (_, index) => getName(model.name_siteadr[index])).join(', '),
  );
}
if (process.env.POSE_REPORT === '1') {
  const data = new mujoco.MjData(model);
  for (let index = 0; index < Math.min(model.nu, definition.layout.homeJoints.length); index += 1) {
    const home = definition.layout.homeJoints[index];
    data.ctrl[index] = home;
    const transmissionType = model.actuator_trntype[index];
    const jointId = model.actuator_trnid[index * 2];
    if ((transmissionType === 0 || transmissionType === 1) && jointId >= 0) {
      const jointType = model.jnt_type[jointId];
      if (jointType === 2 || jointType === 3) {
        data.qpos[model.jnt_qposadr[jointId]] = home;
      }
    }
  }
  mujoco.mj_forward(model, data);
  const rootName = 'base_link';
  for (let instance = 0; instance < definition.layout.instanceCount; instance += 1) {
    const prefixedRoot = `r${instance}_${rootName}`;
    const bodyId = Array.from({ length: model.nbody }, (_, index) => index).find(
      (index) => getName(model.name_bodyadr[index]) === prefixedRoot,
    );
    const rootPosition = bodyId === undefined
      ? null
      : Array.from(data.xpos.slice(bodyId * 3, bodyId * 3 + 3));
    const tcpName = definition.layout.primaryTcpSite
      ? definition.layout.primaryTcpSite.replace(/^r0_/, `r${instance}_`)
      : `r${instance}_tcp`;
    const siteId = Array.from({ length: model.nsite }, (_, index) => index).find(
      (index) => getName(model.name_siteadr[index]) === tcpName,
    );
    const tcpPosition = siteId === undefined
      ? null
      : Array.from(data.site_xpos.slice(siteId * 3, siteId * 3 + 3));
    console.log(`instance ${instance}: root=${JSON.stringify(rootPosition)} tcp=${JSON.stringify(tcpPosition)}`);
  }
  data.delete();
}
if (process.env.INITIAL_CONTACT_REPORT === '1') {
  const data = new mujoco.MjData(model);
  for (let index = 0; index < Math.min(model.nu, definition.layout.homeJoints.length); index += 1) {
    const home = definition.layout.homeJoints[index];
    data.ctrl[index] = home;
    const transmissionType = model.actuator_trntype[index];
    const jointId = model.actuator_trnid[index * 2];
    if ((transmissionType === 0 || transmissionType === 1) && jointId >= 0) {
      const jointType = model.jnt_type[jointId];
      if (jointType === 2 || jointType === 3) {
        data.qpos[model.jnt_qposadr[jointId]] = home;
      }
    }
  }
  mujoco.mj_forward(model, data);

  const penetratingContacts = [];
  for (let index = 0; index < data.ncon; index += 1) {
    const contact = data.contact.get(index);
    if (!contact || contact.dist >= -1e-4) continue;
    const body1 = model.geom_bodyid[contact.geom1];
    const body2 = model.geom_bodyid[contact.geom2];
    penetratingContacts.push({
      distance: contact.dist,
      pair: `${getName(model.name_bodyadr[body1])}/${getName(model.name_geomadr[contact.geom1])}`
        + ` <-> ${getName(model.name_bodyadr[body2])}/${getName(model.name_geomadr[contact.geom2])}`,
    });
  }
  penetratingContacts.sort((left, right) => left.distance - right.distance);
  console.log(`initial penetrating contacts: ${penetratingContacts.length}/${data.ncon}`);
  for (const { distance, pair } of penetratingContacts.slice(0, 30)) {
    console.log(`  ${distance.toFixed(6)}m ${pair}`);
  }
  if (
    process.env.INITIAL_CONTACT_STRICT === '1'
    && penetratingContacts.some(({ distance }) => distance < -0.005)
  ) {
    throw new Error('Initial scene penetration exceeds 5mm');
  }
  data.delete();
}
model.delete();
