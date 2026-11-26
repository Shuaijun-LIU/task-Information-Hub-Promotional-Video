import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { SoftShadows } from '@react-three/drei';
import { useMujoco } from 'mujoco-react';
import type { MujocoModel } from 'mujoco-react';
import {
  DataTexture, GridHelper, Mesh, MeshPhysicalMaterial, PCFSoftShadowMap,
  RepeatWrapping, RGBAFormat, UnsignedByteType,
} from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { applyRedBirdieFinish } from './redBirdieMaterials';

const MJ_GEOM_BOX = 6;

function modelName(model: MujocoModel, address: number) {
  let name = '';
  for (let i = address; model.names[i]; i += 1) name += String.fromCharCode(model.names[i]);
  return name;
}

function powderCoatGrain() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let seed = 7319;
  for (let i = 0; i < size * size; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = 206 + (seed >>> 28);
    pixels.set([value, value, value, 255], i * 4);
  }
  const texture = new DataTexture(pixels, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(14, 14);
  texture.needsUpdate = true;
  return texture;
}

/** Render finishes and edge highlights; the MuJoCo joints/colliders remain authoritative. */
export function TablePresentation() {
  const simulation = useMujoco();
  const { scene, gl } = useThree();
  const appliedModel = useRef<MujocoModel | null>(null);
  const resources = useMemo(() => ({
    grain: powderCoatGrain(),
    materials: new Map<string, MeshPhysicalMaterial>(),
    geometries: new Set<BufferGeometry>(),
    textures: new Map<string, Texture>(),
  }), []);

  useEffect(() => {
    const previous = gl.shadowMap.type;
    gl.shadowMap.type = PCFSoftShadowMap;
    document.documentElement.dataset.presentationStatus = 'loading';
    return () => {
      gl.shadowMap.type = previous;
      resources.grain.dispose();
      resources.materials.forEach((material) => material.dispose());
      resources.geometries.forEach((geometry) => geometry.dispose());
      resources.textures.forEach((texture) => texture.dispose());
      delete document.documentElement.dataset.presentationStatus;
      delete document.documentElement.dataset.presentationMeshes;
    };
  }, [gl, resources]);

  useFrame(() => {
    if (simulation.status !== 'ready') return;
    const model = simulation.mjModelRef.current;
    if (!model || appliedModel.current === model) return;
    const named = model as MujocoModel & { name_matadr: Int32Array };
    const meshes: Array<Mesh<BufferGeometry, Material>> = [];
    scene.traverse((object) => {
      if (object instanceof GridHelper) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => { material.transparent = true; material.opacity = 0.28; material.depthWrite = false; });
      }
      if (object instanceof Mesh && Number.isInteger(object.userData.geomID)) {
        meshes.push(object as Mesh<BufferGeometry, Material>);
      }
    });
    const expected = Array.from(model.geom_group).filter((group) => group !== 3).length;
    if (meshes.length < expected) return;

    for (const mesh of meshes) {
      const geom = mesh.userData.geomID as number;
      const geomName = modelName(model, model.name_geomadr[geom]);
      const bodyName = modelName(model, model.name_bodyadr[model.geom_bodyid[geom]]);
      const matId = model.geom_matid[geom];
      const matName = matId < 0 ? '' : modelName(model, named.name_matadr[matId]).replace(/^r\d+_/, '');
      if (applyRedBirdieFinish(mesh, model, geom, matName, geomName, resources)) continue;
      const floor = bodyName === 'assembly_platform' || bodyName === 'platform_inset';
      const tabletop = geomName === 'table_top';
      const tableMetal = geomName.startsWith('table_') && !tabletop;
      const silverLink = ['gray_mat', 'light_medium_gray_mat', 'light_blue'].includes(matName);
      const mark = ['white_mat', 'red_mat'].includes(matName);
      const finish = floor ? `floor-${bodyName}` : tabletop ? 'green-coating' : tableMetal ? 'silver-frame' : `${matName}-robot`;
      let material = resources.materials.get(finish);
      if (!material) {
        const source = mesh.material as Material & { color?: { clone(): MeshPhysicalMaterial['color'] } };
        material = new MeshPhysicalMaterial({
          color: source.color?.clone(),
          metalness: floor ? 0.05 : tabletop ? 0.02 : tableMetal ? 0.78 : silverLink ? 0.48 : mark ? 0.08 : 0.26,
          roughness: floor ? 0.84 : tabletop ? 0.72 : tableMetal ? 0.34 : silverLink ? 0.43 : mark ? 0.45 : 0.4,
          clearcoat: tabletop ? 0.08 : !floor && !tableMetal && !silverLink && !mark ? 0.1 : 0,
          clearcoatRoughness: 0.56,
          envMapIntensity: floor ? 0.4 : tabletop ? 0.18 : tableMetal ? 1.1 : silverLink ? 0.75 : 0.7,
          transparent: source.transparent,
          opacity: source.opacity,
        });
        if (tabletop) {
          material.roughnessMap = resources.grain;
          material.bumpMap = resources.grain;
          material.bumpScale = 0.00012;
        }
        if (floor) material.color.multiplyScalar(0.72);
        resources.materials.set(finish, material);
      }
      mesh.material.dispose();
      mesh.material = material;
      mesh.userData.surfaceFinish = finish;
      mesh.castShadow = mesh.receiveShadow = true;
      if (geomName.startsWith('table_') && model.geom_type[geom] === MJ_GEOM_BOX) {
        const dimensions = Array.from(model.geom_size.slice(geom * 3, geom * 3 + 3), (size) => size * 2);
        const radius = Math.min(tabletop ? 0.006 : 0.003, Math.min(...dimensions) / 4);
        const rounded = new RoundedBoxGeometry(dimensions[0], dimensions[1], dimensions[2], 2, radius);
        mesh.geometry.dispose();
        mesh.geometry = rounded;
        resources.geometries.add(rounded);
      }
    }
    appliedModel.current = model;
    document.documentElement.dataset.presentationStatus = 'ready';
    document.documentElement.dataset.presentationMeshes = String(meshes.length);
  });

  return <>
    <SoftShadows size={32} samples={8} />
    <ambientLight intensity={0.18} />
    <hemisphereLight args={['#ffffff', '#6c726b', 0.35]} />
    <directionalLight position={[-2.6, -3.5, 5]} intensity={2.4} color="#ffffff" castShadow
      shadow-mapSize={[2048, 2048]} shadow-camera-left={-2.4} shadow-camera-right={2.4}
      shadow-camera-top={2.4} shadow-camera-bottom={-2.4} shadow-camera-near={0.1} shadow-camera-far={10}
      shadow-normalBias={0.006} shadow-bias={-0.00015} shadow-radius={3} />
    <directionalLight position={[3, -0.2, 2.8]} intensity={0.55} color="#f4f7ff" />
    <directionalLight position={[-1, 3, 3.5]} intensity={0.75} color="#fffaf3" />
  </>;
}
