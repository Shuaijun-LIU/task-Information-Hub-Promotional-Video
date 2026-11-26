import { useEffect, useRef } from 'react';
import { button, useControls } from 'leva';
import { useThree } from '@react-three/fiber';
import { useMujoco, findJointByName, findBodyByName } from 'mujoco-react';
import { scene } from './configs';

export function RedBirdieControls() {
  const simulation = useMujoco();
  const simulationRef = useRef(simulation);
  simulationRef.current = simulation;
  const getView = useThree((state) => state.get);
  const setOpen = (open: boolean) => {
    const current = simulationRef.current;
    if (!current.isReady) return;
    current.api.setCtrl({ package_lid_servo: open ? 1.91986 : 0,
      package_left_flap_servo: open ? 1.5708 : 0, package_right_flap_servo: open ? 1.5708 : 0 });
    document.documentElement.dataset.packageOpen = String(open);
  };
  const view = (close: boolean) => {
    const { camera, controls } = getView();
    const position = close ? [0.25, -0.90, 1.46] : scene.camera.position;
    const target = close ? [0, 0.01, 1.16] : scene.orbitTarget;
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(target[0], target[1], target[2]);
    const orbit = controls as unknown as { target: { set(x:number,y:number,z:number):void }; update():void };
    orbit?.target.set(target[0], target[1], target[2]);
    orbit?.update();
  };
  useControls('Package', {
    'Open box': button(() => setOpen(true)),
    'Close box': button(() => setOpen(false)),
    'Inspect object': button(() => view(true)),
    'Overview': button(() => view(false)),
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
        const joint = (name: string) => data.qpos[model.jnt_qposadr[findJointByName(model, name)]];
        return { box: position('package_box'), plush: position('toy_plush'),
          lid: joint('package_lid_hinge'), leftFlap: joint('package_flap_l_hinge'), rightFlap: joint('package_flap_r_hinge') };
      },
    };
    return () => { delete window.redBirdieTask; delete document.documentElement.dataset.packageOpen; };
  }, [simulation]);
  return null;
}
