import { useCallback, useEffect, useRef, useState, type RefObject, type MutableRefObject } from 'react';
import { OrbitControls, Html, Stats, Environment } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Leva, useControls, button } from 'leva';
import {
  MujocoProvider, MujocoCanvas, IkGizmo, DragInteraction, ContactMarkers, Debug,
  useSelectionHighlight, useMujoco, useGravityCompensation,
  findBodyByName, findJointByName, findSiteByName,
} from 'mujoco-react';
import type { IkContextValue, MujocoModel, MujocoSimAPI } from 'mujoco-react';
import { consumeMujocoContacts } from './mujocoContact.js';
import { scene } from './configs';
import { SceneSwitcher } from './SceneSwitcher';
import { TablePresentation } from './TablePresentation';
import { RedBirdieControls } from './RedBirdieControls';
import { FourArmDemo } from './FourArmDemo';
import type { ControlTarget } from './controlTargets.js';
import { IndustrialArmController } from './controllers/IndustrialArmController';
import { useSelectedIkController } from './controllers/useSelectedIkController';
import { useClickSelect } from './useClickSelect';
import { KeyboardHelp } from './KeyboardHelp';
import { GitHubLink } from './GitHubLink';

function LoadingOverlay() {
  const sim = useMujoco();
  if (sim.isReady) return null;
  return (
    <Html center>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
        color: sim.isError ? '#f87171' : '#94a3b8',
        fontFamily: 'system-ui, sans-serif',
      }}>
        {sim.isError ? (
          <span style={{ fontSize: 14 }}>{sim.error}</span>
        ) : (
          <>
            <div style={{
              width: 32,
              height: 32,
              border: '3px solid #334155',
              borderTop: '3px solid #38bdf8',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }} />
            <span style={{ fontSize: 14 }}>Loading model...</span>
            <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
          </>
        )}
      </div>
    </Html>
  );
}

/** Composable gravity compensation — uses the hook. */
function GravityCompensation({ enabled }: { enabled: boolean }) {
  useGravityCompensation(enabled);
  return null;
}

/** Composable click-to-select — uses hooks. */
function ClickSelectOverlay() {
  const selectedBodyId = useClickSelect();
  useSelectionHighlight(selectedBodyId);
  return null;
}

function modelName(model: MujocoModel, address: number) {
  let name = '';
  for (let index = address; model.names[index] !== 0; index += 1) {
    name += String.fromCharCode(model.names[index]);
  }
  return name;
}

/** The original PiPER IK, gripper controls, and inspection diagnostics. */
function SceneChildren({ target, resetGeneration, showGizmo, onReset, controllerRef, demoActive }: {
  target: ControlTarget;
  resetGeneration: number;
  showGizmo: boolean;
  onReset: () => void;
  controllerRef: MutableRefObject<IkContextValue | null>;
  demoActive: boolean;
}) {
  const simulation = useMujoco();
  const { camera, controls: viewControls } = useThree();
  const { controller: ik, resolvedSiteName } = useSelectedIkController(target, resetGeneration);
  useEffect(() => {
    controllerRef.current = ik;
    return () => { if (controllerRef.current === ik) controllerRef.current = null; };
  }, [controllerRef, ik]);
  useEffect(() => {
    document.documentElement.dataset.controlTarget = target.key;
    if (resolvedSiteName) document.documentElement.dataset.ikSite = resolvedSiteName;
    else delete document.documentElement.dataset.ikSite;
  }, [target.key, resolvedSiteName]);

  useEffect(() => {
    if (simulation.status !== 'ready') return;
    const model = simulation.mjModelRef.current;
    const data = simulation.mjDataRef.current;
    if (!model || !data) return;
    const collectPositions = (
      names: string[],
      findId: (name: string) => number,
      positions: Float64Array,
    ) => Object.fromEntries(names.map((name) => {
      const id = findId(name);
      if (id < 0) throw new Error(`Could not resolve diagnostic position: ${name}`);
      const offset = id * 3;
      return [name, [positions[offset], positions[offset + 1], positions[offset + 2]]];
    })) as Record<string, [number, number, number]>;
    const diagnostics = {
      getPhysicsDiagnostics() {
        const warnings=data.warning as {size():number;get(index:number):{number:number;lastinfo:number;delete():void}|undefined;delete():void};
        const counts=[];
        try {for(let i=0;i<warnings.size();i++) {const warning=warnings.get(i);if(!warning)continue;try {counts.push({index:i,count:warning.number,lastInfo:warning.lastinfo});}finally {warning.delete();}}}finally {warnings.delete();}
        return {contacts:data.ncon,constraints:Number(data.nefc),arenaBytes:Number(data.narena),peakArenaBytes:Number(data.maxuse_arena),warnings:counts};
      },
      setInspectionCamera(position: [number,number,number], target: [number,number,number]) {
        camera.position.set(...position);
        camera.lookAt(...target);
        const orbit = viewControls as unknown as { target?: { set(x:number,y:number,z:number):void }; update?():void } | null;
        orbit?.target?.set(...target);
        orbit?.update?.();
      },
      getSimulationTime: () => data.time,
      getCtrl: () => Array.from(simulation.api.getCtrl()),
      getQpos: () => Array.from(simulation.api.getQpos()),
      getQvel: () => Array.from(data.qvel),
      getBodyPositions: (names: string[]) => collectPositions(
        names,
        (name) => findBodyByName(model, name),
        data.xpos,
      ),
      getSitePositions: (names: string[]) => collectPositions(
        names,
        (name) => findSiteByName(model, name),
        data.site_xpos,
      ),
      getSiteOrientations: (names: string[]) => Object.fromEntries(names.map((name) => {
        const id = findSiteByName(model, name);
        if (id < 0) throw new Error(`Could not resolve diagnostic orientation: ${name}`);
        const offset = id * 9;
        return [name, Array.from(data.site_xmat.slice(offset, offset + 9))];
      })),
      getBodyOrientations: (names: string[]) => Object.fromEntries(names.map((name) => {
        const id = findBodyByName(model, name);
        if (id < 0) throw new Error(`Could not resolve diagnostic body: ${name}`);
        const offset = id * 4;
        return [name, [
          data.xquat[offset],
          data.xquat[offset + 1],
          data.xquat[offset + 2],
          data.xquat[offset + 3],
        ] as [number, number, number, number]];
      })) as Record<string, [number, number, number, number]>,
      getJointPositions: (names: string[]) => Object.fromEntries(names.map((name) => {
        const id = findJointByName(model, name);
        if (id < 0) throw new Error(`Could not resolve diagnostic joint: ${name}`);
        return [name, data.qpos[model.jnt_qposadr[id]]];
      })),
      getJointSettings: (names: string[]) => names.map((name) => {
        const id = findJointByName(model, name);
        if (id < 0) throw new Error(`Could not resolve diagnostic joint: ${name}`);
        return {
          name,
          axis: Array.from(model.jnt_axis.slice(id * 3, id * 3 + 3)),
          range: Array.from(model.jnt_range.slice(id * 2, id * 2 + 2)),
          reference: model.qpos0[model.jnt_qposadr[id]],
          position: data.qpos[model.jnt_qposadr[id]],
        };
      }),
      getContacts: () => consumeMujocoContacts(data.contact, data.ncon).map((contact) => {
        const body1 = model.geom_bodyid[contact.geom1];
        const body2 = model.geom_bodyid[contact.geom2];
        return {
          geom1: contact.geom1,
          geom2: contact.geom2,
          geomName1: modelName(model, model.name_geomadr[contact.geom1]),
          geomName2: modelName(model, model.name_geomadr[contact.geom2]),
          distance: contact.distance,
          body1: modelName(model, model.name_bodyadr[body1]),
          body2: modelName(model, model.name_bodyadr[body2]),
        };
      }),
      reset: onReset,
      moveIkTargetBy: (x: number, y: number, z: number) => {
        if (!ik) return false;
        ik.syncTargetToSite();
        const nextTarget = ik.ikTargetRef.current.position.clone();
        nextTarget.x += x;
        nextTarget.y += y;
        nextTarget.z += z;
        ik.moveTarget(nextTarget);
        return true;
      },
    };
    window.robotDemo = diagnostics;
    return () => { if (window.robotDemo === diagnostics) delete window.robotDemo; };
  }, [simulation, camera, viewControls, ik, target.key, onReset]);

  return <>
    {ik && showGizmo && <group userData={{ sensorOverlay: true }}>
      <IkGizmo key={`gizmo-${target.key}`} controller={ik} siteName={target.ik?.siteName} scale={scene.gizmoScale} />
    </group>}
    <IndustrialArmController key={`industrial-${target.key}`} target={target} enabled={!demoActive} />
  </>;
}

export function App() {
  const apiRef = useRef<MujocoSimAPI>(null);
  const controllerRef = useRef<IkContextValue | null>(null);
  const [resetGeneration, setResetGeneration] = useState(0);
  const [demoActive, setDemoActive] = useState(false);
  const performanceStatsRef = useRef<HTMLDivElement>(null!);
  const statsParent = performanceStatsRef as unknown as RefObject<HTMLElement>;
  const { controlTarget: targetKey } = useControls({
    controlTarget: {
      value: scene.controlTargets[0].key,
      options: Object.fromEntries(scene.controlTargets.map(({ label, key }) => [label, key])),
      label: 'Control target',
    },
  });
  const target = scene.controlTargets.find(({ key }) => key === targetKey) ?? scene.controlTargets[0];
  const reset = useCallback(() => {
    // Stop the previous IK target before physics can overwrite the home controls.
    controllerRef.current?.setIkEnabled(false);
    apiRef.current?.reset();
    controllerRef.current?.syncTargetToSite();
    setDemoActive(false);
    setResetGeneration((generation) => generation + 1);
  }, []);
  const startDemo = useCallback(() => {
    controllerRef.current?.setIkEnabled(false);
    apiRef.current?.reset();
    setResetGeneration((generation) => generation + 1);
    setDemoActive(true);
  }, []);
  const sim = useControls('Simulation', {
    paused: false,
    speed: { value: 1.0, min: 0.1, max: 3.0, step: 0.1 },
    gravityCompensation: { value: false, label: 'gravity compensation' },
    gizmo: { value: true, label: 'IK gizmo' },
    reset: button(reset),
  });
  const debug = useControls('Debug', { contacts: false, sites: false, joints: false });
  useEffect(() => {
    document.documentElement.dataset.sceneKey = scene.key;
    document.body.classList.toggle('scene-with-unboxing', scene.key === 'piperTable');
    if (!document.documentElement.dataset.sceneStatus) document.documentElement.dataset.sceneStatus = 'loading';
  }, []);
  const onReady = useCallback((api: MujocoSimAPI) => {
    const bodies = api.getBodies();
    const count = bodies.filter(({ name }) => /^r\d+_base_link$/.test(name)).length;
    document.documentElement.dataset.sceneKey = scene.key;
    document.documentElement.dataset.sceneStatus = 'ready';
    document.documentElement.dataset.sceneBodies = String(bodies.length);
    document.documentElement.dataset.sceneInstances = String(count);
    console.info(`[scene] ${scene.key} ready with ${count} instances and ${bodies.length} bodies`);
  }, []);
  const onError = useCallback((error: Error) => {
    document.documentElement.dataset.sceneStatus = 'error';
    document.documentElement.dataset.sceneError = error.message;
    console.error(`[scene] ${scene.key} failed: ${error.message}`);
  }, []);

  return <MujocoProvider>
    <SceneSwitcher />
    <Leva hidden={demoActive} theme={{ sizes: { rootWidth: '320px', controlWidth: '185px' } }} />
    <MujocoCanvas ref={apiRef} config={scene.config} onReady={onReady} onError={onError}
      camera={{ position: scene.camera.position, up: [0, 0, 1], fov: scene.camera.fov, near: 0.01, far: 100 }}
      paused={sim.paused || demoActive} speed={sim.speed} shadows style={{ width: '100%', height: '100%' }}>
      <OrbitControls enableDamping dampingFactor={0.1} target={scene.orbitTarget} makeDefault />
      <LoadingOverlay />
      <GravityCompensation enabled={sim.gravityCompensation} />
      <SceneChildren target={target} resetGeneration={resetGeneration} showGizmo={sim.gizmo && !demoActive}
        onReset={reset} controllerRef={controllerRef} demoActive={demoActive} />
      <ClickSelectOverlay />
      {!demoActive && <DragInteraction />}
      {scene.key === 'piperTable' && <RedBirdieControls resetGeneration={resetGeneration} />}
      {scene.key === 'piperTable' && <FourArmDemo active={demoActive} onStart={startDemo} onExit={reset} />}
      <group userData={{ sensorOverlay: true }}>
        <ContactMarkers visible={debug.contacts} />
        <Debug showSites={debug.sites} showJoints={debug.joints} />
      </group>
      <Environment files={`${import.meta.env.BASE_URL}assets/environment/st_fagans_interior_1k.hdr`}
        background={scene.key === 'piperTable' ? 'only' : true} backgroundBlurriness={1} backgroundIntensity={0.6}
        environmentIntensity={scene.key === 'piperTable' ? 0.75 : 0.5} />
      {scene.key === 'piperTable' && <Environment files={`${import.meta.env.BASE_URL}assets/environment/studio_small_03_1k.hdr`}
        background={false} backgroundBlurriness={1} backgroundIntensity={0.6} environmentIntensity={0.75} />}
      {scene.key === 'piperTable' ? <TablePresentation /> : <>
        <ambientLight intensity={0.4} />
        <directionalLight position={[2, -2, 5]} intensity={1.5} castShadow />
        <directionalLight position={[-1, 1, 3]} intensity={0.3} />
      </>}
      <gridHelper args={[4, 40, '#64748b', '#94a3b8']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.001]} />
      <Stats parent={statsParent} showPanel={0} />
      <Stats parent={statsParent} showPanel={1} />
      <Stats parent={statsParent} showPanel={2} />
    </MujocoCanvas>
    <div ref={performanceStatsRef} className="performance-stats" style={demoActive ? { display: 'none' } : undefined}
      aria-label="Performance statistics: frames per second, frame time, and memory">
      <span className="performance-stats__label">Scene performance</span>
    </div>
    {!demoActive && <KeyboardHelp robotKey={scene.controlFamily} controlTargetLabel={target.label} />}
    <GitHubLink />
  </MujocoProvider>;
}
