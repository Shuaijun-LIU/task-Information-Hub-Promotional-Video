// Official PiPER arm-group zero: all six revolute coordinates are zero.
// Joint-frame calibration is stored in the Scene 2 MJCF, separately from this pose.
export const PIPER_TABLE_HOME = [0, 0, 0, 0, 0, 0, 0];
export const PIPER_TABLE_LAYOUT = {
  instanceCount: 4,
  floorHeight: 0.112,
  tableHeight: 0.78,
  workSurfaceHeight: 0.892,
  tableWidth: 1.2,
  mounts: [
    { position: [-0.35, -0.35, 0.892], yaw: 45 },
    { position: [0.35, -0.35, 0.892], yaw: 135 },
    { position: [0.35, 0.35, 0.892], yaw: 225 },
    { position: [-0.35, 0.35, 0.892], yaw: 315 },
  ],
  primaryTcpSite: 'r0_tcp',
  homeJoints: Array.from({ length: 4 }, () => [...PIPER_TABLE_HOME]).flat(),
  xmlPatches: [],
  sceneObjects: [],
  camera: { position: [1.1, -3.3, 2.6], fov: 45 },
  orbitTarget: [0.16, 0.06, 0.58],
};
