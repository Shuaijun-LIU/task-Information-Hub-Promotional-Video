import { Float32BufferAttribute, Mesh, MeshPhysicalMaterial, SRGBColorSpace, TextureLoader, RepeatWrapping, DoubleSide } from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import type { MujocoModel } from 'mujoco-react';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type TexturedModel = MujocoModel & {
  mesh_texcoordadr: Int32Array;
  mesh_facetexcoord: Int32Array;
  mesh_texcoord: Float32Array;
};
type Resources = {
  materials: Map<string, MeshPhysicalMaterial>;
  geometries: Set<BufferGeometry>;
  textures: Map<string, Texture>;
};

/** Restore OBJ face UVs omitted by the generic MuJoCo renderer, then shade
 * the same native meshes used for picking and body dragging. */
export function applyRedBirdieFinish(mesh: Mesh<BufferGeometry, Material>, model: MujocoModel, geom: number, name: string, geomName: string, resources: Resources) {
  if (!/^(package_|toy_)/.test(name)) return false;
  const materialName = name.replace(/^(package_|toy_)m_/, '');
  const fabric = /^(fabric_|belly|eye_|toe_thread|red_thread|rope$)/.test(materialName);
  const felt = materialName === 'felt_orange';
  const window = materialName === 'window';
  const original = mesh.material as MeshPhysicalMaterial;
  const key = `birdie-${name}`;
  const texture = (file: string, color = false, repeat = 1) => {
    const key = `${file}-${color}-${repeat}`;
    let map = resources.textures.get(key);
    if (!map) {
      map = new TextureLoader().load(`${import.meta.env.BASE_URL}assets/red-birdie/textures/${file}.png`);
      // Upright panel maps use MuJoCo's image origin. The top photograph runs
      // from the front hinge to the rear lip, so its V direction is opposite.
      map.flipY = file === 'box_top';
      if (color) map.colorSpace = SRGBColorSpace;
      map.wrapS = map.wrapT = RepeatWrapping;
      map.repeat.set(repeat, repeat);
      map.anisotropy = 4;
      resources.textures.set(key, map);
    }
    return map;
  };
  let material = resources.materials.get(key);
  if (!material) {
    material = new MeshPhysicalMaterial({
      color: original.color.clone(),
      metalness: 0,
      roughness: window ? 0.16 : fabric ? 0.96 : felt ? 0.94 : 0.78,
      sheen: fabric || felt ? 0.55 : 0,
      sheenRoughness: 0.9,
      sheenColor: fabric ? '#6b1b25' : '#7a3015',
      clearcoat: window ? 1 : !fabric && !felt ? 0.025 : 0,
      clearcoatRoughness: 0.55,
      envMapIntensity: window ? 0.7 : 0.35,
      specularIntensity: fabric || felt ? 0.07 : 0.30,
      // Thin cardboard is planar. Averaging its outer/inner edge normals makes
      // false bright seams where the perforated side panel is triangulated.
      flatShading: /^(box_|paper_)/.test(materialName),
      side: DoubleSide,
      transparent: window,
      opacity: window ? 0.10 : 1,
      depthWrite: !window,
    });
    if (/^(box_|paper_|rope$|fabric_|felt_|belly$|eye_(left|right)$)/.test(materialName)) {
      const file = materialName === 'fabric_pile' ? 'fabric_red' : materialName;
      material.map = texture(file, true, /^fabric_|^felt_/.test(materialName) ? 3 : 1);
      material.color.setRGB(1, 1, 1);
      if (materialName === 'fabric_red' || materialName === 'fabric_pile') material.color.multiplyScalar(0.65);
      if (materialName === 'fabric_gold') material.color.multiplyScalar(0.60);
      if (felt) material.color.multiplyScalar(0.70);
      if (/^box_/.test(materialName) && materialName !== 'box_front') material.color.multiplyScalar(0.55);
      if (materialName === 'paper_inner') material.color.multiplyScalar(0.60);
      if (materialName === 'paper_edge') material.color.multiplyScalar(0.65);
    }
    const bumpName = materialName === 'fabric_pile' ? '' : materialName === 'belly' || /^eye_/.test(materialName) ? 'fabric_white' : /^(fabric_|felt_)/.test(materialName) ? materialName : '';
    if (bumpName) {
      material.bumpMap = texture(`${bumpName}_bump`, false, 5);
      material.bumpScale = felt ? 0.00014 : 0.00038;
    }
    if (/^(box_|paper_)/.test(materialName)) {
      material.bumpMap = texture('paper_bump', false, 4);
      material.bumpScale = 0.000045;
    }
    if (materialName === 'fabric_white' || materialName === 'belly') material.sheenColor.set('#d9dde0');
    if (materialName === 'fabric_gold') material.sheenColor.set('#9b793a');
    if (/^eye_/.test(materialName)) { material.sheenColor.set('#b4bac0'); material.sheen = 0.24; }
    if (materialName === 'fabric_pile') { material.specularIntensity = 0; material.sheen = 0.35; }
    resources.materials.set(key, material);
  }
  if (model.geom_type[geom] === 7) {
    const named = model as TexturedModel;
    const id = model.geom_dataid[geom];
    const uvAddress = named.mesh_texcoordadr[id];
    if (uvAddress >= 0) {
      let source = mesh.geometry;
      // OBJ triangle soup must be welded before averaging curved cloth normals;
      // otherwise the body and eyes acquire flat polygon facets.
      const smooth = /^toy_v_(body|belly|wings|feet|beak|eye_)/.test(geomName) || /^package_v_(rope_|cord_)/.test(geomName);
      if (smooth) {
        const copy = source.clone();
        copy.deleteAttribute('normal');
        source = mergeVertices(copy, 1e-6);
        source.computeVertexNormals();
        copy.dispose();
      }
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      if (smooth) source.dispose();
      const faces = model.mesh_facenum[id], faceAddress = model.mesh_faceadr[id];
      const uv = new Float32Array(faces * 6);
      for (let i = 0; i < faces * 3; i += 1) {
        const index = uvAddress + named.mesh_facetexcoord[faceAddress * 3 + i];
        uv[i * 2] = named.mesh_texcoord[index * 2];
        uv[i * 2 + 1] = named.mesh_texcoord[index * 2 + 1];
      }
      geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      mesh.geometry.dispose();
      mesh.geometry = geometry;
      resources.geometries.add(geometry);
    }
  }
  mesh.material.dispose();
  mesh.material = material;
  mesh.castShadow = !window && materialName !== 'fabric_pile';
  mesh.receiveShadow = true;
  mesh.userData.surfaceFinish = `red-birdie-${materialName}`;
  return true;
}
