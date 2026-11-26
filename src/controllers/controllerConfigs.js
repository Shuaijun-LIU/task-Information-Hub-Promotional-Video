export function getIndustrialGripperBinding(target) {
  const gripper = target.gripperControl;
  if (
    !gripper
    || !Number.isFinite(gripper.openValue)
    || !Number.isFinite(gripper.closedValue)
  ) {
    throw new Error(`Control target ${target.key} has no valid gripper control`);
  }
  return {
    v: {
      actuator: gripper.actuator,
      toggle: [gripper.openValue, gripper.closedValue],
    },
  };
}
