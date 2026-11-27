// Drive the actual paper hinges in order, using measured joint positions.
export function createPackageMotion() {
  return { desired: false, phase: 'closed', holdLid: 0, holdLeft: 0, holdRight: 0 };
}

export function requestPackageMotion(motion, open, positions) {
  if (motion.desired === open) return;
  motion.desired = open;
  motion.holdLid = Math.max(0, positions.lid);
  motion.holdLeft = Math.max(0, positions.leftFlap);
  motion.holdRight = Math.max(0, positions.rightFlap);
  motion.phase = open ? 'releasing' : 'foldingTab';
}

export function advancePackageMotion(motion, positions) {
  const held = [motion.holdLid, motion.holdLeft, motion.holdRight, -0.95];
  switch (motion.phase) {
    case 'releasing':
      if (positions.tab < -0.78) motion.phase = 'opening';
      return held;
    case 'opening':
      if (positions.lid > 1.80 && positions.tab > 1.44 && positions.leftFlap > 1.4 && positions.rightFlap > 1.4) motion.phase = 'open';
      return [1.91986, 1.5708, 1.5708, positions.lid > 0.45 ? 1.5708 : -0.95];
    case 'open': return [1.91986, 1.5708, 1.5708, 1.5708];
    case 'foldingTab':
      if (positions.tab < -0.78) motion.phase = 'closingFlaps';
      return held;
    case 'closingFlaps':
      if (Math.max(Math.abs(positions.leftFlap), Math.abs(positions.rightFlap)) < 0.08) motion.phase = 'closingLid';
      return [motion.holdLid, 0, 0, -0.95];
    case 'closingLid':
      if (Math.abs(positions.lid) < 0.035) motion.phase = 'seating';
      return [0, 0, 0, -0.95];
    case 'seating':
      if (Math.abs(positions.tab) < 0.05) motion.phase = 'closed';
      return [0, 0, 0, 0];
    default: return [0, 0, 0, 0];
  }
}
