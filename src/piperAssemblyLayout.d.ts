import type { SceneConfig } from 'mujoco-react';
interface SceneLayout { instanceCount: number; yawStepDegrees: number; homeJoints: number[]; xmlPatches: SceneConfig['xmlPatches']; sceneObjects: SceneConfig['sceneObjects']; camera: { position: [number,number,number]; fov: number }; orbitTarget: [number,number,number] }

export interface AlternateAssemblyLayout extends SceneLayout {
  ringRadius: number;
  workSurfaceHeight: number;
  primaryTcpSite: string;
  primaryGripperActuator: string;
  taskStations: Record<string, [number, number, number]>;
}

export const PIPER_HOME: number[];
export const PIPER_ASSEMBLY1_LAYOUT: AlternateAssemblyLayout;
