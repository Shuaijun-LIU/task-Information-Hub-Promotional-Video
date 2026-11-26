const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

export function KeyboardHelp({
  robotKey,
  controlTargetLabel,
  controlMode,
}: {
  robotKey: string;
  controlTargetLabel: string;
  controlMode?: 'arm' | 'planar-mobile' | 'action-sequence';
}) {
  const lines = controlMode === 'planar-mobile'
    ? [
      'W/S — Move forward/back',
      'A/D — Turn left/right',
      'Double-click — Select body',
    ]
    : robotKey === 'industrialArm' ? ['V — Toggle gripper', 'Drag gizmo — Move arm (IK)', `${MOD}+click — Drag body`, 'Double-click — Select body'] : undefined;
  if (!lines) return null;

  return (
    <div className="keyboard-help">
      <div className="keyboard-help__title">Keyboard</div>
      <div className="keyboard-help__target">Controls: {controlTargetLabel}</div>
      {lines.map((l) => (
        <div className="keyboard-help__line" key={l}>{l}</div>
      ))}
    </div>
  );
}
