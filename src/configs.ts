import type { SceneConfig } from 'mujoco-react';
import { PIPER_ASSEMBLY1_LAYOUT as layout } from './piperAssemblyLayout.js';
import { createPiperTargets } from './controlTargets.js';
import { PIPER_TABLE_LAYOUT as table } from './piperTableLayout.js';

export const assemblyScene = {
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

export const tableScene = {
  key: 'piperTable',
  label: 'Piper Table — Scene 2',
  controlFamily: 'industrialArm',
  config: {
    src: `${import.meta.env.BASE_URL}assets/`,
    sceneFile: 'piper-table/scene.xml',
    homeJoints: table.homeJoints,
    xmlPatches: table.xmlPatches,
    sceneObjects: table.sceneObjects,
  } satisfies SceneConfig,
  camera: table.camera,
  orbitTarget: table.orbitTarget,
  gizmoScale: 0.08,
  controlTargets: createPiperTargets().map((target) => ({
    ...target,
    gripperControl: { ...target.gripperControl!, eventDriven: true },
    ik: { ...target.ik!, enforceJointLimits: true },
  })),
};

export const scene = /\/scene2(?:\/index\.html)?\/?$/.test(window.location.pathname)
  ? tableScene : assemblyScene;
