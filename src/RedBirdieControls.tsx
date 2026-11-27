import { useEffect, useRef } from 'react';
import { button, useControls } from 'leva';
import { useThree } from '@react-three/fiber';
import { useMujoco, useBeforePhysicsStep, findJointByName, findBodyByName } from 'mujoco-react';
import { scene } from './configs';
import { createPackageMotion, requestPackageMotion, advancePackageMotion } from './packageMotion.js';
import type { MujocoModel, MujocoData } from 'mujoco-react';

export function RedBirdieControls({ resetGeneration }: { resetGeneration: number }) {
  const simulation = useMujoco();
  const simulationRef = useRef(simulation);
  simulationRef.current = simulation;
  const getView = useThree((state) => state.get);
  const motion = useRef(createPackageMotion());
  const previousTime = useRef(0);
  const jointPositions = (model: MujocoModel, data: MujocoData) => {
    const joint = (name: string) => data.qpos[model.jnt_qposadr[findJointByName(model,name)]];
    return {lid: joint('package_lid_hinge'), tab: joint('package_tab_hinge'),
      leftFlap: joint('package_flap_l_hinge'), rightFlap: joint('package_flap_r_hinge')};
  };
  const applyTargets = (values: number[]) => simulationRef.current.api?.setCtrl({
    package_lid_servo: values[0], package_left_flap_servo: values[1],
    package_right_flap_servo: values[2], package_tab_servo: values[3] });
  const setOpen = (open: boolean) => {
    const current = simulationRef.current;
    if (!current.isReady) return;
    const positions=jointPositions(current.mjModelRef.current!,current.mjDataRef.current!);
    requestPackageMotion(motion.current,open,positions);
    applyTargets(advancePackageMotion(motion.current,positions));
    document.documentElement.dataset.packageOpen = String(open);
  };
  useBeforePhysicsStep((model,data) => {
    if (data.time < previousTime.current) motion.current=createPackageMotion();
    previousTime.current=data.time;
    applyTargets(advancePackageMotion(motion.current,jointPositions(model,data)));
  });
  useEffect(() => { motion.current=createPackageMotion(); previousTime.current=0; },[resetGeneration]);
  const view = (mode: 'object' | 'closure' | 'handles' | 'overview') => {
    const { camera, controls } = getView();
    const positions = { object:[0.25,-0.90,1.46], closure:[-.068,.458,1.372], handles:[.52,-.10,1.27], overview:scene.camera.position };
    const targets = { object:[0,.01,1.13], closure:[-.0246,.1018,1.17], handles:[.08,.01,1.09], overview:scene.orbitTarget };
    const position = positions[mode], target = targets[mode];
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(target[0], target[1], target[2]);
    const orbit = controls as unknown as { target: { set(x:number,y:number,z:number):void }; update():void };
    orbit?.target.set(target[0], target[1], target[2]);
    orbit?.update();
  };
  useControls('Package', {
    'Open box': button(() => setOpen(true)),
    'Close box': button(() => setOpen(false)),
    'Inspect object': button(() => view('object')),
    'Inspect closure': button(() => view('closure')),
    'Inspect handles': button(() => view('handles')),
    'Overview': button(() => view('overview')),
  });
  useEffect(() => {
    if (!simulation.isReady) return;
    window.redBirdieTask = {
      setOpen,
      getState() {
        const model = simulation.mjModelRef.current!, data = simulation.mjDataRef.current!;
        const position = (name: string) => {
          const id = findBodyByName(model, name);
          return Array.from(data.xpos.slice(id*3,id*3+3));
        };
        return { box: position('package_box'), plush: position('toy_plush'),
          ...jointPositions(model,data), phase:motion.current.phase };
      },
    };
    return () => { delete window.redBirdieTask; delete document.documentElement.dataset.packageOpen; };
  }, [simulation]);
  return null;
}
