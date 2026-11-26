import type { SceneConfig } from 'mujoco-react';
import { PIPER_ASSEMBLY1_LAYOUT as layout } from './piperAssemblyLayout.js';
import { createPiperTargets } from './controlTargets.js';

export const scene = {
  key: 'piperAssembly1',
  label: 'Piper Assembly1',
  controlFamily: 'industrialArm',
  config: {
    src: `${import.meta.env.BASE_URL}assets/piper-assembly1/`,
    sceneFile: 'scene.xml',
    homeJoints: layout.homeJoints,
    xmlPatches: layout.xmlPatches,
    sceneObjects: layout.sceneObjects,
  } satisfies SceneConfig,
  camera: layout.camera,
  orbitTarget: layout.orbitTarget,
  gizmoScale: 0.08,
  controlTargets: createPiperTargets(),
};
