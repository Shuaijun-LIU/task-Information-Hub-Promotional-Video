import type { ControlTarget } from '../controlTargets.js';
export function getIndustrialGripperBinding(target: ControlTarget): Record<string, { actuator: string; toggle: [number, number] }>;
