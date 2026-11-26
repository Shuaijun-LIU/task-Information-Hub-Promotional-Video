# Scene 2: PiPER model audit

## Scene and zero pose

Scene 2 contains four independent AgileX PiPER arms and one fixed dark-green
square table. The table is 1.6 × 1.6 m, with a 0.78 m top surface. Mount centers
are `(±0.65, ±0.65, 0.78)` m. Each arm's forward direction points toward the
table center. The arm group starts at `[0, 0, 0, 0, 0, 0]`, with closed grippers.

This is the folded, nearly parallel upper-arm/forearm pose shown in the
[manufacturer's real-hardware zero photograph](https://github.com/agilexrobotics/piper_ros/blob/ac41fcbcdda598f01b51cf6175ed9a24d0dacadc/asserts/pictures/piper_zero.png),
and defined by the official
[arm-group zero state](https://github.com/agilexrobotics/piper_ros/blob/ac41fcbcdda598f01b51cf6175ed9a24d0dacadc/src/piper_moveit/piper_with_gripper_moveit/config/piper_description.srdf).
It replaces the earlier scene's `[0, 1.57, -1.3485, 0, 0, 0]` configuration.

## Joint conventions and limits

The audit uses the official
[current ROS URDF](https://github.com/agilexrobotics/piper_ros/blob/ac41fcbcdda598f01b51cf6175ed9a24d0dacadc/src/piper_description/urdf/piper_description.urdf).
The manufacturer's [firmware note](https://github.com/agilexrobotics/piper_ros/tree/ac41fcbcdda598f01b51cf6175ed9a24d0dacadc#0-注意urdf版本)
explains the 2° J2/J3 coordinate changes at firmware S-V1.6-3. Scene 2 uses
MuJoCo joint references of −2° at J2 and +2° at J3 to express that calibration
in the existing CAD mesh frames. Its displayed and commanded zero remains
zero. The wrist origin is expressed in the equivalent CAD frame as
`(-0.000088259, 0.091, 0)` m.

| Joint | Range used, radians | Approximate degrees |
|---|---|---|
| J1 | −2.618 … 2.618 | ±150° |
| J2 | 0 … 3.14 | 0 … 180° |
| J3 | −2.967 … 0 | −170° … 0° |
| J4 | −1.745 … 1.745 | ±100° |
| J5 | −1.22 … 1.22 | ±70° |
| J6 | −2.0944 … 2.0944 | ±120° |
| Left finger | 0 … 0.035 m | Prismatic |
| Right finger | −0.035 … 0 m | Prismatic, coupled to the left |

These are the limits of the pinned ROS URDF, including its conservative J6
range. Some newer AgileX SDK presets expose ±170° at J6; Scene 2 consistently
uses the ROS-model convention above. J3, J4 and J6 correct the earlier
Menagerie-derived limits of `−2.697 … 0`, `±1.832` and `±3.14` respectively.

All six arm joints are revolute. Each local axis is `(0, 0, 1)` in its joint's
own frame; the world axes alternate according to the joint-frame rotations.
The two finger joints are prismatic, with the existing equal-and-opposite
mechanical coupling retained. IK uses the compiled joint ranges when solving,
so requested joint targets stay inside the same ranges as the physics model.

The native MuJoCo check compares joint origins and signed axis directions
against independently calculated official-URDF forward kinematics at zero and
a nonzero six-joint configuration for all four mounts. The measured maximum
origin difference is **0.0166 mm**, consistent with rounded source transforms.
It also checks one second of zero-pose holding, actuator coordinate semantics,
finite state, physical gripper opening and coupled-finger motion.

## Color reference

Sources are the manufacturer's
[PiPER product photograph](https://global.agilex.ai/cdn/shop/files/piper_product.jpg?v=1793791054&width=1200)
and the real-hardware zero photograph linked above. These show black motor
housings and wrist/gripper hardware, gunmetal link structures, small metallic
details, and white/red branding.

| Component | Scene 2 appearance |
|---|---|
| Base and shoulder motor housing | Near-black |
| Upper arm and forearm structures | Dark gunmetal gray |
| Elbow and joint covers | Black/dark charcoal |
| Wrist, tool flange and gripper | Predominantly black |
| Existing logo lettering and accents | White/silver and red details retained |
| Tabletop | Matte dark green |
| Table legs and supporting frame | Deeper green |

Color values approximate the photographs; they are visual material settings,
not a manufacturer-specified paint code. The model retains separate material
regions instead of applying one color to every part.

## Reproduce

```bash
npm test
npm run typecheck
npm run build:pages
node scripts/validate-mjcf.mjs piperTable
npm run verify:scene2
```

The browser check verifies all four control targets, gripper-state preservation
when changing arms, bounded IK, reset, diagnostics and local asset loading.
