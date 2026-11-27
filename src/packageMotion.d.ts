export interface PackagePositions { lid: number; tab: number; leftFlap: number; rightFlap: number; }
export interface PackageMotion { desired: boolean; phase: string; holdLid: number; holdLeft: number; holdRight: number; }
export function createPackageMotion(): PackageMotion;
export function requestPackageMotion(motion: PackageMotion, open: boolean, positions: PackagePositions): void;
export function advancePackageMotion(motion: PackageMotion, positions: PackagePositions): number[];
