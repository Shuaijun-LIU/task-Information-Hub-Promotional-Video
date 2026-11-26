import { useEffect } from 'react';
import { findActuatorByName, useKeyboardTeleop, useMujoco } from 'mujoco-react';

import type { ControlTarget } from '../controlTargets.js';
import { getIndustrialGripperBinding } from './controllerConfigs.js';

/** Selected industrial arm gripper toggle; IK is supplied by SceneChildren. */
export function IndustrialArmController({
  target,
  enabled = true,
}: {
  target: ControlTarget;
  enabled?: boolean;
}) {
  const simulation = useMujoco();
  const eventDriven = target.gripperControl?.eventDriven === true;
  useKeyboardTeleop({
    bindings: getIndustrialGripperBinding(target),
    enabled: enabled && !eventDriven,
  });
  useEffect(() => {
    if (!eventDriven || !enabled || simulation.status !== 'ready') return;
    const model = simulation.mjModelRef.current;
    const data = simulation.mjDataRef.current;
    const gripper = target.gripperControl;
    if (!model || !data || !gripper) return;
    const actuator = findActuatorByName(model, gripper.actuator);
    if (actuator < 0) return;
    const toggle = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'v' || event.repeat) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const current = data.ctrl[actuator];
      data.ctrl[actuator] = Math.abs(current - gripper.closedValue) < Math.abs(current - gripper.openValue)
        ? gripper.openValue : gripper.closedValue;
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, [eventDriven, enabled, simulation.status, simulation.mjModelRef, simulation.mjDataRef, target]);
  return null;
}
