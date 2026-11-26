import type { AlternateAssemblyLayout } from './piperAssemblyLayout.js';
export const PIPER_TABLE_HOME: number[];
export const PIPER_TABLE_LAYOUT: Omit<AlternateAssemblyLayout, 'ringRadius' | 'taskStations' | 'primaryGripperActuator' | 'yawStepDegrees'> & {
  tableWidth: number;
  floorHeight: number;
  tableHeight: number;
  mounts: Array<{ position: [number, number, number]; yaw: number }>;
};
