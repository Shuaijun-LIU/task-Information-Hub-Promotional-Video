import type { ThreeElements } from '@react-three/fiber';

declare global {
  interface Window {
    redBirdieTask?: {
      setOpen(open: boolean): void;
      getState(): { box: number[]; plush: number[]; lid: number; tab: number; leftFlap: number; rightFlap: number; phase:string };
    };
    robotDemo?: {
      getSimulationTime(): number;
      getCtrl(): number[];
      setInspectionCamera(position: [number,number,number], target: [number,number,number]): void;
      getPhysicsDiagnostics(): {contacts:number;constraints:number;arenaBytes:number;peakArenaBytes:number;warnings:Array<{index:number;count:number;lastInfo:number}>};
      getQpos(): number[];
      getQvel(): number[];
      getBodyPositions(names: string[]): Record<string, [number, number, number]>;
      getSitePositions(names: string[]): Record<string, [number, number, number]>;
      getSiteOrientations(names: string[]): Record<string, number[]>;
      getBodyOrientations(names: string[]): Record<string, [number, number, number, number]>;
      getJointPositions(names: string[]): Record<string, number>;
      getJointSettings(names: string[]): Array<{ name: string; axis: number[]; range: number[]; reference: number; position: number }>;
      getContacts(): Array<{
        geom1: number;
        geom2: number;
        geomName1: string;
        geomName2: string;
        distance: number;
        body1: string;
        body2: string;
      }>;
      reset(): void;
      moveIkTargetBy(x: number, y: number, z: number): boolean;
    };
  }
}

declare module 'react/jsx-runtime' {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
}
