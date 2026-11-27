import { useEffect, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMujoco } from 'mujoco-react';
import { Vector3 } from 'three';

type Stage = { start: number; label: string; detail: string; roles: string[] };
type Replay = { fps: number; nq: number; stages: Stage[]; frames: number[][] };
type Status = 'ready' | 'playing' | 'paused' | 'complete';

const cameraWide = new Vector3(1.10, -1.65, 2.10);
const cameraOpen = new Vector3(1.08, 1.42, 2.12);
const cameraTransfer = new Vector3(-.48, -1.64, 1.79);
const cameraLift = new Vector3(.87, -1.62, 1.73);
const cameraPosition = new Vector3();
type Orbit = { target: Vector3; update: () => void };
const overlayRoot = { current: document.body };
const overlayPosition = () => [0, 0];

export function FourArmDemo({
  active, onStart, onExit,
}: {
  active: boolean;
  onStart: () => void;
  onExit: () => void;
}) {
  const sim = useMujoco();
  const { camera, controls } = useThree();
  const [replay, setReplay] = useState<Replay>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState<Status>('ready');
  const [shownTime, setShownTime] = useState(0);
  const [follow, setFollow] = useState(true);
  const time = useRef(0);
  const nextPaint = useRef(true);
  const previousDisplay = useRef(-1);
  const qpos = useRef<Float64Array | null>(null);
  const manualView = useRef<{ position: Vector3; target: Vector3 } | null>(null);
  const orbit = controls as unknown as Orbit | null;

  useEffect(() => {
    if (active || !manualView.current || !orbit) return;
    camera.position.copy(manualView.current.position);
    orbit.target.copy(manualView.current.target);
    orbit.update();
    manualView.current = null;
  }, [active, camera, orbit]);

  useEffect(() => {
    const request = new AbortController();
    const load = async () => {
      const response = await fetch(`${import.meta.env.BASE_URL}assets/piper-table/unboxing.json`, {
        signal: request.signal,
      });
      if (!response.ok) throw new Error('The replay could not be loaded.');
      const data = await response.json() as Replay;
      if (data.fps <= 0 || !data.stages.length || !data.frames.length || data.frames[0].length !== data.nq) {
        throw new Error('The replay data is incomplete.');
      }
      setReplay(data);
    };
    load().catch(() => {
      if (!request.signal.aborted) setError('The four-arm replay could not be loaded. Reload to retry.');
    });
    return () => request.abort();
  }, []);

  const duration = replay ? (replay.frames.length - 1) / replay.fps : 0;
  const stageIndex = replay
    ? Math.max(0, replay.stages.filter((stage) => stage.start <= shownTime + .0001).length - 1)
    : 0;
  const stage = replay?.stages[stageIndex];
  const model = sim.mjModelRef?.current;
  const compatible = sim.isReady && replay && replay.nq === model?.nq;

  function seek(seconds: number, play = false) {
    time.current = Math.min(duration, Math.max(0, seconds));
    nextPaint.current = true;
    setShownTime(time.current);
    setStatus(play ? 'playing' : time.current === duration ? 'complete' : 'paused');
  }

  function play() {
    if (!compatible) return;
    if (!active) {
      if (orbit) manualView.current = { position: camera.position.clone(), target: orbit.target.clone() };
      onStart();
      seek(0, true);
    } else if (status === 'playing') {
      setStatus('paused');
    } else {
      seek(status === 'complete' ? 0 : time.current, true);
    }
  }

  useFrame((_state, delta) => {
    if (!active || !compatible || !replay) return;
    if (status === 'playing') {
      // Low frame rates still show the motion. Clamping also avoids skipping
      // an entire phase after returning to a previously hidden browser tab.
      time.current = Math.min(duration, time.current + Math.min(delta, .16));
      nextPaint.current = true;
    }
    if (!nextPaint.current) return;
    nextPaint.current = false;

    const index = Math.min(replay.frames.length - 1, time.current * replay.fps);
    const a = replay.frames[Math.floor(index)];
    const b = replay.frames[Math.ceil(index)];
    const fraction = index - Math.floor(index);
    if (!qpos.current) qpos.current = new Float64Array(replay.nq);
    for (let j = 0; j < replay.nq; j++) {
      qpos.current[j] = a[j] + (b[j] - a[j]) * fraction;
    }
    sim.api.setQpos(qpos.current);

    if (follow) {
      const t = time.current;
      const blend = (begin: number, finish: number) => {
        const u = Math.min(1, Math.max(0, (t - begin) / (finish - begin)));
        return u * u * (3 - 2 * u);
      };
      // Orbit around the carton through the open side, then frame the toy
      // from the front through the final three-to-four-arm transfer.
      const angle = (a: Vector3) => Math.atan2(a.y, a.x);
      const radius = (a: Vector3) => Math.hypot(a.x, a.y);
      const turnToRear = blend(1.25, replay.stages[1].start + 1.8);
      const turnToFront = blend(replay.stages[2].start - 1.3, replay.stages[2].start + 2.0);
      const turnToLift = blend(replay.stages[5].start + .55, replay.stages[6].start + .9);
      const yaw = angle(cameraWide) + (angle(cameraOpen) - angle(cameraWide)) * turnToRear
        + (angle(cameraTransfer) - angle(cameraOpen)) * turnToFront
        + (angle(cameraLift) - angle(cameraTransfer)) * turnToLift;
      const r = radius(cameraWide) + (radius(cameraOpen) - radius(cameraWide)) * turnToRear
        + (radius(cameraTransfer) - radius(cameraOpen)) * turnToFront
        + (radius(cameraLift) - radius(cameraTransfer)) * turnToLift;
      const z = cameraWide.z + (cameraOpen.z - cameraWide.z) * turnToRear
        + (cameraTransfer.z - cameraOpen.z) * turnToFront
        + (cameraLift.z - cameraTransfer.z) * turnToLift;
      cameraPosition.set(r * Math.cos(yaw), r * Math.sin(yaw), z);
      camera.position.copy(cameraPosition);
      const rising = blend(replay.stages[2].start + 3.3, replay.stages[3].start);
      orbit?.target.set(.025 * rising, 0, 1.045 + .18 * rising);
      orbit?.update();
    }

    if (Math.abs(time.current - previousDisplay.current) >= .08 || time.current === duration) {
      previousDisplay.current = time.current;
      setShownTime(time.current);
    }
    if (time.current === duration && status === 'playing') setStatus('complete');
  }, -2);

  const isPlaying = active && status === 'playing';
  if (!active) {
    return <Html portal={overlayRoot} calculatePosition={overlayPosition} wrapperClass="unboxing-overlay"
      zIndexRange={[1050, 1050]}>
      <div className="unboxing-launch">
        <button type="button" disabled={!compatible} onClick={play}>
          <span className="unboxing-play-icon" aria-hidden="true">▶</span> Play four-arm unboxing
        </button>
        {error && <small role="status">{error}</small>}
        {replay && sim.isReady && !compatible && <small role="status">The replay and scene model do not match.</small>}
      </div>
    </Html>;
  }

  return <Html portal={overlayRoot} calculatePosition={overlayPosition} wrapperClass="unboxing-overlay"
    zIndexRange={[1050, 1050]}>
    <section className="unboxing-player" aria-label="Four-arm unboxing replay">
      <div className="unboxing-player__top">
        <div>
          <span className="unboxing-player__eyebrow">Four-arm unboxing · Motion replay</span>
          <strong role="status">{status === 'complete' ? 'Four-arm lift complete' : stage?.label}</strong>
        </div>
        <button type="button" className="unboxing-exit" onClick={() => {
          setStatus('ready');
          setFollow(true);
          onExit();
        }}>Exit demo</button>
      </div>
      <p>{stage?.detail}</p>
      <ul className="unboxing-roles" aria-label="Arm roles">
        {stage?.roles.map((role, index) => <li key={index}><b>Arm {index + 1}</b> {role}</li>)}
      </ul>
      <input aria-label="Replay time" aria-valuetext={`${shownTime.toFixed(1)} seconds`}
        className="unboxing-timeline" type="range" min={0} max={(replay?.frames.length ?? 1) - 1}
        step={1} value={Math.round(shownTime * (replay?.fps ?? 30))}
        onChange={(event) => seek(Number(event.currentTarget.value) / (replay?.fps ?? 30))} />
      <div className="unboxing-player__bottom">
        <button type="button" onClick={play}>
          {isPlaying ? 'Pause' : status === 'complete' ? 'Replay' : 'Play'}
        </button>
        <button type="button" disabled={stageIndex === 0}
          onClick={() => seek(replay!.stages[stageIndex - 1].start)}>Previous</button>
        <button type="button" disabled={stageIndex >= (replay?.stages.length ?? 1) - 1}
          onClick={() => seek(replay!.stages[stageIndex + 1].start)}>Next</button>
        <span className="unboxing-time">{status === 'complete' ? Math.ceil(duration) : Math.floor(shownTime)} / {Math.ceil(duration)} s</span>
        <label className="unboxing-camera">
          <input type="checkbox" checked={follow} onChange={(event) => {
            setFollow(event.currentTarget.checked);
            nextPaint.current = true;
          }} /> Follow camera
        </label>
      </div>
    </section>
  </Html>;
}
