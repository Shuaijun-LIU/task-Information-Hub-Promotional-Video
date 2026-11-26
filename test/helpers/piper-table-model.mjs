import { readFileSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import loadMujoco from 'mujoco-js';

export async function createTableModel() {
  const mujoco = await loadMujoco();
  const root = new URL('../../public/assets/', import.meta.url);
  const visit = (relative) => {
    for (const entry of readdirSync(new URL(relative, root), { withFileTypes: true })) {
      const path = `${relative}${entry.name}`;
      if (entry.isDirectory()) { visit(`${path}/`); continue; }
      const dest = `/working/${path}`;
      mujoco.FS.mkdirTree(dirname(dest));
      mujoco.FS.writeFile(dest, readFileSync(new URL(path, root)));
    }
  };
  visit('piper-table/');
  visit('red-birdie/');
  visit('piper-assembly1/robots/piper/assets/');
  const model = mujoco.MjModel.loadFromXML('/working/piper-table/scene.xml');
  return { mujoco, model, data: new mujoco.MjData(model) };
}

export function modelName(model, address) {
  let name = '';
  for (let i = address; model.names[i]; i += 1) name += String.fromCharCode(model.names[i]);
  return name;
}

export function namedId(model, type, name) {
  const addresses = model[`name_${type}adr`];
  for (let i = 0; i < addresses.length; i += 1) if (modelName(model, addresses[i]) === name) return i;
  throw new Error(`Missing ${type}: ${name}`);
}
