// Official PiPER arm-group zero: all six revolute coordinates are zero.
// Joint-frame calibration is stored in the Scene 2 MJCF, separately from this pose.
export const PIPER_TABLE_HOME = [0, 0, 0, 0, 0, 0, 0];
export const PIPER_TABLE_LAYOUT = {
  instanceCount: 4,
  workSurfaceHeight: 0.78,
  tableWidth: 1.6,
  mounts: [
    { position: [-0.65, -0.65, 0.78], yaw: 45 },
    { position: [0.65, -0.65, 0.78], yaw: 135 },
    { position: [0.65, 0.65, 0.78], yaw: 225 },
    { position: [-0.65, 0.65, 0.78], yaw: 315 },
  ],
  primaryTcpSite: 'r0_tcp',
  homeJoints: Array.from({ length: 4 }, () => [...PIPER_TABLE_HOME]).flat(),
  xmlPatches: [],
  sceneObjects: [],
  camera: { position: [1.21, -3.2, 2.5], fov: 45 },
  orbitTarget: [0.21, 0.06, 0.74],
};
