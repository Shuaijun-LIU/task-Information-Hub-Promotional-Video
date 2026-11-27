"""Plan the Scene 2 unboxing replay against the published MuJoCo model.

Run with NumPy, SciPy and MuJoCo 3.3.7. No hardware or GPU is required.
"""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import xml.etree.ElementTree as ET

import mujoco as mj
import numpy as np
from scipy.optimize import least_squares
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parents[1]
FPS = 30
UP = np.array([0., 0., 1.])
BRACES, PICKER, OPENER = (0, 2), 1, 3


def unit(vector):
    return vector / np.linalg.norm(vector)


def hand_frame(direction, down=-UP):
    """PiPER TCP +Z points out of the fingers, +Y is the jaw travel axis."""
    z = unit(direction)
    x = unit(down - z * np.dot(down, z))
    return np.column_stack([x, np.cross(z, x), z])


def ease(u):
    return u ** 3 * (10 + u * (-15 + 6 * u))


def mix(a, b, u):
    return a + (b - a) * u


class Planner:
    def __init__(self):
        self.model = mj.MjModel.from_xml_path(str(ROOT / 'public/assets/piper-table/scene.xml'))
        self.data = mj.MjData(self.model)
        mj.mj_forward(self.model, self.data)
        self.base = np.array([self.data.body(f'r{a}_base_link').xpos.copy() for a in range(4)])
        self.tcp = [self.data.site(f'r{a}_tcp').id for a in range(4)]
        self.arm_joints = [[self.model.joint(f'r{a}_joint{j}').id for j in range(1, 9)] for a in range(4)]
        self.addresses = self.model.jnt_qposadr[self.arm_joints]
        self.box = self.data.body('package_box').xpos.copy()
        self.box_frame = self.data.body('package_box').xmat.copy().reshape(3, 3)
        self.hinge = self.data.body('package_lid').xpos.copy()
        self.plush = self.data.body('toy_plush').xpos.copy()
        self.plush_addr = self.model.joint('toy_plush_free').qposadr.item()
        self.hinges = [self.model.joint(f'package_{name}_hinge').qposadr.item()
                       for name in ['lid', 'flap_l', 'flap_r', 'tab']]
        self.motion = []
        self.stages = []
        self.joints = np.zeros((4, 6))
        self.jaws = np.zeros(4)
        self.paper = np.zeros(4)
        self.penetrations = defaultdict(lambda: (0, 0, ''))
        self.record()

    def aim(self, arm, point, rotation, angles=None):
        bounds = self.model.jnt_range[self.arm_joints[arm][:6]].T.copy()
        addresses = self.addresses[arm, :6]
        site = self.tcp[arm]
        previous = self.joints[arm].copy()

        def residual(q):
            self.data.qpos[addresses] = q
            mj.mj_kinematics(self.model, self.data)
            current = self.data.site_xmat[site].reshape(3, 3)
            delta = Rotation.from_matrix(rotation @ current.T).as_rotvec()
            tip = self.data.site_xpos[site] - .047 * current[:, 2]
            return np.r_[tip - point, delta * .14]

        seed = previous if angles is None else angles
        def fit(initial):
            return least_squares(residual, np.clip(initial, *bounds), bounds=bounds,
                                 max_nfev=70, ftol=1e-8, xtol=1e-8, gtol=1e-8)

        out = fit(seed)
        if np.linalg.norm(out.fun) > .0018:
            radial_yaw = np.arctan2(rotation[1, 2], rotation[0, 2])
            base_yaw = np.arctan2(-self.base[arm, 1], -self.base[arm, 0])
            yaw = (radial_yaw - base_yaw + np.pi) % (2 * np.pi) - np.pi
            alternate = fit([yaw, 1.30, -1.6, 0, .1, 0])
            if np.linalg.norm(alternate.fun) < np.linalg.norm(out.fun):
                out = alternate
        error = np.linalg.norm(out.fun[:3])
        if error > .0018 or np.linalg.norm(out.fun[3:]) > .006:
            raise ValueError(f'{len(self.motion)/FPS:.2f}s arm {arm+1}: IK {point.round(3)} '
                             f'error {error*1000:.1f} mm / rotation {np.linalg.norm(out.fun[3:])/.14:.3f} rad')
        self.joints[arm] = out.x

    def radial(self, arm, target):
        return unit(np.r_[target[:2] - self.base[arm, :2], 0.])

    def approach_frame(self, arm, point, pitch=0, yaw=0):
        axis = Rotation.from_euler('z', yaw, degrees=True).apply(self.radial(arm, point))
        return hand_frame(axis + np.tan(np.deg2rad(pitch)) * UP)

    def slide(self, arm, start, finish, fraction, pitch=0, yaw=0):
        point = mix(start, finish, fraction)
        self.aim(arm, point, self.approach_frame(arm, point, pitch, yaw))

    def record(self):
        d, m = self.data, self.model
        for a in range(4):
            d.qpos[self.addresses[a]] = [*self.joints[a], self.jaws[a], -self.jaws[a]]
        d.qpos[self.hinges] = self.paper
        d.qpos[self.plush_addr:self.plush_addr + 3] = self.plush
        mj.mj_forward(m, d)
        frame = len(self.motion)
        for contact in d.contact:
            if contact.dist > -.00035:
                continue
            names = [m.body(m.geom_bodyid[g]).name for g in contact.geom]
            arms = [n[:2] for n in names if n.startswith(('r0_', 'r1_', 'r2_', 'r3_'))]
            if not arms or len(arms) == 2 and arms[0] == arms[1]:
                continue
            pair = ' / '.join(sorted(names))
            if -contact.dist > self.penetrations[pair][0]:
                self.penetrations[pair] = (-contact.dist, frame / FPS,
                                           ' / '.join(str(g) for g in contact.geom))
        self.motion.append(d.qpos.round(7).tolist())

    @property
    def time(self):
        return (len(self.motion) - 1) / FPS

    def stage(self, label, detail, roles):
        self.stages.append({'start': self.time, 'label': label, 'detail': detail, 'roles': roles})

    def segment(self, seconds, apply):
        count = round(seconds * FPS)
        for tick in range(1, count + 1):
            apply(ease(tick / count))
            self.record()

    def hold(self, seconds):
        self.segment(seconds, lambda _: None)

    def joints_to(self, targets, seconds, jaws=None):
        start = self.joints.copy()
        fingers = self.jaws.copy()
        def update(u):
            for arm, target in targets.items():
                self.joints[arm] = mix(start[arm], target, u)
            for arm, target in (jaws or {}).items():
                self.jaws[arm] = mix(fingers[arm], target, u)
        self.segment(seconds, update)

    def joint_goal(self, arm, point, frame):
        saved = self.joints[arm].copy()
        self.aim(arm, point, frame)
        result = self.joints[arm].copy()
        self.joints[arm] = saved
        return result

    def local_box(self, x, y, z):
        return self.box + self.box_frame @ [x, y, z]

    def lid_pose(self, angle):
        lid_rotation = self.box_frame @ Rotation.from_rotvec([angle, 0, 0]).as_matrix()
        lateral = mix(-.010, -.044, ease(np.clip((angle - .18) / .65, 0, 1)))
        point = self.hinge + lid_rotation @ [lateral, .175, 0.]
        radial = self.radial(OPENER, point)
        pitch = np.deg2rad(np.interp(angle, [0, .45, 1.0, 1.35, 2.15], [0, 2, 13, 12, 7]))
        hand = hand_frame(radial + np.tan(pitch) * UP)
        normal = lid_rotation[:, 2]
        along = hand.T @ normal
        reach = abs(along[0]) * .012 + abs(along[1]) * .0045 + max(along[2] * .002, -along[2] * .028)
        return point - normal * (reach + .001), hand

    def grasp_point(self, plush):
        return plush + self.box_frame @ [-.022, -.0036, .235]

    def plan(self):
        self.stage('Brace the carton', 'Two arms steady the opposite side panels.',
                   ['Brace left', 'Stand by', 'Brace right', 'Stand by'])
        contacts = {0: self.local_box(-.1149, -.035, .158),
                    2: self.local_box(.1146, .034, .158)}
        pre = {a: p - self.radial(a, p) * .065 for a, p in contacts.items()}
        self.joints_to({a: self.joint_goal(a, p, self.approach_frame(a, p, -17))
                        for a, p in pre.items()}, 1.5, {0: .018, 2: .018})
        def brace(u):
            for a in BRACES:
                self.slide(a, pre[a], contacts[a], u, -17)
        self.segment(.8, brace)
        self.hold(.3)

        self.stage('Release and open', 'Arm 4 releases the tuck tab and lifts the lid.',
                   ['Brace left', 'Stand by', 'Brace right', 'Open carton'])
        rim, orient = self.lid_pose(0)
        rim_pre = rim - orient[:, 2] * .085
        self.joints_to({OPENER: self.joint_goal(OPENER, rim_pre, orient)}, 1.3, {OPENER: .002})
        self.segment(.75, lambda u: self.aim(OPENER, mix(rim_pre, rim, u), orient))
        def unlatch(u):
            self.paper[3] = -.95 * u
            self.jaws[OPENER] = .002
        self.segment(.48, unlatch)

        def open_carton(u):
            angle = 2.15 * u
            self.paper[:] = [angle, ease(np.clip((angle - .32) / .9, 0, 1)) * 1.84,
                             ease(np.clip((angle - .32) / .9, 0, 1)) * 1.84,
                             -.95]
            self.aim(OPENER, *self.lid_pose(angle))
        self.segment(1.65, open_carton)
        opened, orient = self.lid_pose(2.15)
        opener_park = opened - orient[:, 2] * .228 + UP * .025
        self.segment(.75, lambda u: self.aim(OPENER, mix(opened, opener_park, u), orient))
        self.segment(.24, lambda u: self.paper.__setitem__(3, mix(-.95, 1.56, u)))
        self.hold(.2)

        self.stage('Extract the plush', 'Arm 2 grips the crest and lifts the plush straight up through the opening.',
                   ['Brace left', 'Lift by crest', 'Brace right', 'Clear opening'])
        packed = self.plush.copy()
        crest = self.grasp_point(packed)
        pick_pre = crest + UP * .184
        pick_heights = [0, .015, .030, .065, .110, .145, .184, .240, .320, .39]
        pick_pitch = PchipInterpolator(pick_heights, [-54, -49, -46, -41, -35, -28, -21, -8, 18, 30])
        pick_yaw = PchipInterpolator(pick_heights, [32, 28, 22, 12, 7, 11, 15, 8, 0, 0])
        def pick_rotation(point):
            z = point[2] - crest[2]
            return self.approach_frame(PICKER, point, pick_pitch(z), pick_yaw(z))
        outside = np.array([.184, -.063, crest[2] + .145])
        high_side = np.r_[outside[:2], pick_pre[2]]
        entry = np.array([.246, -.212, outside[2] - .015])
        self.joints_to({PICKER: self.joint_goal(PICKER, entry, self.approach_frame(PICKER, entry, -21))},
                       1.25, {PICKER: .012})
        def approach(a, b, u, pitch, yaw):
            p = mix(a, b, u)
            self.aim(PICKER, p, self.approach_frame(PICKER, p, pitch, yaw))
        self.segment(.82, lambda u: approach(entry, outside, u, mix(-21, -30, u), mix(0, 12, u)))
        self.segment(.55, lambda u: approach(outside, high_side, u, mix(-30, -21, u), mix(12, 15, u)))
        self.segment(.95, lambda u: self.slide(PICKER, high_side, pick_pre, u, -21, 15))
        def reach_crest(u):
            point = mix(pick_pre, crest, u)
            self.aim(PICKER, point, pick_rotation(point))
        self.segment(1.05, reach_crest)
        self.segment(.48, lambda u: self.jaws.__setitem__(PICKER, mix(.012, .002, u)))

        hover = np.r_[packed[:2], 1.27]
        def carry(target, seconds, pitch, yaw=lambda _: 0):
            origin = self.plush.copy()
            def move(u):
                self.plush = mix(origin, target, u)
                p = self.grasp_point(self.plush)
                self.aim(PICKER, p, self.approach_frame(PICKER, p, pitch(u), yaw(u)))
            self.segment(seconds, move)
        carry(hover, 2.2, lambda u: pick_pitch((hover[2] - packed[2]) * u),
              lambda u: pick_yaw((hover[2] - packed[2]) * u))

        self.stage('Clear the handoff', 'Arm 2 keeps the plush aloft while Arm 4 folds the empty carton closed.',
                   ['Brace left', 'Hold aloft', 'Brace right', 'Close carton'])
        side = np.array([.204, -.032, 1.27])
        carry(side, 1.25, lambda _: 30)
        self.segment(.24, lambda u: self.paper.__setitem__(3, mix(1.56, -.95, u)))
        self.segment(.75, lambda u: self.aim(OPENER, mix(opener_park, opened, u), orient))
        self.segment(1.55, lambda u: open_carton(1 - u))
        self.segment(.38, lambda u: self.paper.__setitem__(3, mix(-.95, 0, u)))
        self.segment(.72, lambda u: self.aim(OPENER, mix(rim, rim_pre, u), self.lid_pose(0)[1]))

        self.stage('Three arms receive', 'Open fingers slide under the plush before Arm 2 lets go.',
                   ['Support below', 'Hold aloft', 'Support below', 'Support below'])
        # Shift just inside the three-hand support polygon before release.
        center = np.array([-.004, .004, 1.255])
        carry(center, 1.55, lambda u: mix(30, 25, u))
        supporter = (0, 2, 3)
        radial = {a: self.radial(a, np.zeros(3)) for a in range(4)}
        supports = {a: np.array([0., 0., center[2] - .0118]) - radial[a] * .039 for a in range(4)}
        # The rear-left fingertips meet the flatter bottom slightly higher
        # than the curved feet on the front side.
        supports[OPENER] += UP * .0010
        lanes = {a: p - radial[a] * .120 for a, p in supports.items()}
        self.segment(.68, lambda u: [
            self.slide(a, contacts[a], contacts[a] - radial[a] * .080, u, -17) for a in BRACES])
        self.joints_to({a: self.joint_goal(a, lanes[a], self.approach_frame(a, lanes[a]))
                        for a in supporter}, 1.5, {a: .012 for a in supporter})
        self.segment(1.05, lambda u: [self.slide(a, lanes[a], supports[a], u) for a in supporter])
        self.hold(.65)

        self.stage('Transfer the load', 'Arm 2 opens its jaws, clears the crest, then joins underneath.',
                   ['Support below', 'Release and join', 'Support below', 'Support below'])
        self.release_frame = len(self.motion) - 1
        self.segment(.48, lambda u: self.jaws.__setitem__(PICKER, mix(.002, .022, u)))
        pick = self.grasp_point(self.plush)
        pick_rot = self.approach_frame(PICKER, pick, 25)
        clear_pick = pick - pick_rot[:, 2] * .110
        self.segment(.7, lambda u: self.aim(PICKER, mix(pick, clear_pick, u), pick_rot))
        self.joints_to({PICKER: self.joint_goal(PICKER, lanes[PICKER],
                                              self.approach_frame(PICKER, lanes[PICKER]))},
                       1.25, {PICKER: .012})
        self.segment(.95, lambda u: self.slide(PICKER, lanes[PICKER], supports[PICKER], u))

        self.stage('Four-arm lift', 'All four arms raise the plush together above the center of the table.',
                   ['Support below', 'Support below', 'Support below', 'Support below'])
        self.lift_frame = len(self.motion) - 1
        def lift(u):
            delta = UP * (.046 * u)
            self.plush = center + delta
            for a, p in supports.items():
                settled = p - UP * (.0010 if a == OPENER else 0.)
                self.slide(a, p, settled + UP * .046, u)
        self.segment(1.7, lift)
        self.hold(1.3)

    def output(self, path):
        data = {'fps': FPS, 'nq': self.model.nq, 'stages': self.stages,
                'support': self.support, 'frames': self.motion}
        path.write_text(json.dumps(data, separators=(',', ':')) + '\n')

    def record_physical_support(self):
        """Leave the plush free under gravity after release, with prescribed finger poses."""
        model = self.model
        robot = self.data
        scene = ET.Element('mujoco')
        substeps = 20
        ET.SubElement(scene, 'option', timestep=str(1 / (FPS * substeps)),
                      integrator='implicitfast', cone='elliptic', impratio='10')
        world = ET.SubElement(scene, 'worldbody')
        toy = ET.SubElement(world, 'body', name='plush')
        ET.SubElement(toy, 'freejoint')
        source = model.body('toy_plush')

        def fmt(values):
            return ' '.join(map(str, values))

        ET.SubElement(toy, 'inertial', pos=fmt(source.ipos), quat=fmt(source.iquat),
                      mass=str(source.mass.item()), diaginertia=fmt(source.inertia))
        geom_types = {2: 'sphere', 4: 'ellipsoid', 6: 'box'}
        pads = []
        for g in range(model.ngeom):
            geom = model.geom(g)
            if not geom.contype.item():
                continue
            body = model.body(model.geom_bodyid[g]).name
            if body == 'toy_plush':
                ET.SubElement(toy, 'geom', type=geom_types[geom.type.item()], pos=fmt(geom.pos),
                              quat=fmt(geom.quat), size=fmt(geom.size), friction=fmt(geom.friction),
                              solref=fmt(geom.solref), solimp=fmt(geom.solimp),
                              condim=str(geom.condim.item()), margin=str(geom.margin.item()))
            elif body.startswith('r') and body.endswith(('link7', 'link8')):
                pad = ET.SubElement(world, 'body', name=f'pad_{g}', mocap='true')
                ET.SubElement(pad, 'geom', type='box', size=fmt(geom.size), friction=fmt(geom.friction))
                pads.append((g, int(body[1])))
        support_model = mj.MjModel.from_xml_string(ET.tostring(scene, encoding='unicode'))
        payload = mj.MjData(support_model)
        payload_slice = slice(self.plush_addr, self.plush_addr + 7)
        payload.qpos[:] = self.motion[self.release_frame][payload_slice]
        quaternion = np.zeros(4)
        force = np.zeros(6)
        owners = dict(pads)

        def normal_loads():
            load = np.zeros(4)
            for i, contact in enumerate(payload.contact):
                a, b = (support_model.body(support_model.geom_bodyid[g]).name for g in contact.geom)
                if a == 'plush':
                    b, a = a, b
                    normal_z = -contact.frame[2]
                else:
                    normal_z = contact.frame[2]
                if b == 'plush':
                    mj.mj_contactForce(support_model, payload, i, force)
                    load[owners[int(a.split('_')[1])]] += max(0., normal_z * force[0])
            return load

        handoff_load = None
        lowest = payload.qpos[2]
        for frame in range(self.release_frame + 1, len(self.motion)):
            a, b = (np.array(self.motion[i]) for i in (frame - 1, frame))
            for step in range(1, substeps + 1):
                robot.qpos[:] = mix(a, b, step / substeps)
                mj.mj_kinematics(model, robot)
                for i, (geom, _) in enumerate(pads):
                    payload.mocap_pos[i] = robot.geom(geom).xpos
                    mj.mju_mat2Quat(quaternion, robot.geom(geom).xmat)
                    payload.mocap_quat[i] = quaternion
                mj.mj_step(support_model, payload)
                lowest = min(lowest, payload.qpos[2])
            self.motion[frame][payload_slice] = payload.qpos.round(7).tolist()
            if frame == self.release_frame + FPS // 2:
                handoff_load = normal_loads()
        final_load = normal_loads()
        if (not np.all(handoff_load[[0, 2, 3]] > .05) or handoff_load[1] > .01
                or not np.all(final_load > .05) or np.linalg.norm(payload.qpos[:2]) > .012
                or lowest < 1.250 or payload.qpos[2] < 1.298):
            raise RuntimeError(f'Unsupported handoff: {handoff_load}, final {final_load}, pose {payload.qpos}')
        self.support = {
            'releaseFrame': self.release_frame, 'liftFrame': self.lift_frame,
            'threeArmNormalLoadsN': handoff_load.round(4).tolist(),
            'finalNormalLoadsN': final_load.round(4).tolist(),
            'lowestHeightAfterReleaseM': round(lowest, 5),
            'finalPlushPositionM': payload.qpos[:3].round(5).tolist(),
        }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'public/assets/piper-table/unboxing.json')
    args = parser.parse_args()
    planner = Planner()
    try:
        planner.plan()
        planner.record_physical_support()
    finally:
        print('Stage times:', [(stage['label'], stage['start']) for stage in planner.stages], flush=True)
        print('Deepest contacts (millimetres):', flush=True)
        for pair, (depth, at, geoms) in sorted(planner.penetrations.items(), key=lambda item: -item[1][0])[:30]:
            print(f'{depth*1000:6.2f} at {at:5.2f}s  {pair} ({geoms})', flush=True)
    planner.output(args.output)
    print(f'Wrote {len(planner.motion)} frames / {planner.time:.1f}s to {args.output}')
