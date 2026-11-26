// Original procedural Assembly1 workcell, retained without geometry changes.
export const fixedBox = (name, size, position, rgba) => ({
  name,
  type: 'box',
  size,
  position,
  rgba,
});

export function repeatPose(pose, count) {
  return Array.from({ length: count }, () => [...pose]).flat();
}

function octagonalHandleMesh() {
  const rings = [
    [-0.105, 0.021], [-0.098, 0.0255], [-0.071, 0.0255], [-0.066, 0.022],
    [-0.058, 0.022], [-0.053, 0.0255], [-0.023, 0.0255], [-0.018, 0.022],
    [-0.010, 0.022], [-0.005, 0.0255], [0.027, 0.0255], [0.039, 0.020],
  ];
  const vertices = rings.flatMap(([x, radius]) => Array.from({ length: 8 }, (_, index) => {
    const angle = Math.PI / 8 + index * Math.PI / 4;
    return [x, radius * Math.cos(angle), radius * Math.sin(angle)];
  }));
  const faces = [];
  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    for (let side = 0; side < 8; side += 1) {
      const next = (side + 1) % 8;
      const a = ring * 8 + side;
      const b = ring * 8 + next;
      const c = (ring + 1) * 8 + next;
      const d = (ring + 1) * 8 + side;
      faces.push([a, b, c], [a, c, d]);
    }
  }
  for (let side = 1; side < 7; side += 1) {
    faces.push([0, side + 1, side]);
    const end = (rings.length - 1) * 8;
    faces.push([end, end + side, end + side + 1]);
  }
  return `vertex="${vertices.flat().map((value) => value.toFixed(6)).join(' ')}" face="${faces.flat().join(' ')}"`;
}

export const SHARED_ASSEMBLY1_WORKCELL_XML = `
    <!-- Four supports hold the movable frame at the same height as its installation pose. -->
    <body name="frame_supports">
      <geom name="frame_support_nw" type="box" pos="-.27 .18 .155" size=".055 .045 .055" rgba=".16 .18 .2 1"/>
      <geom name="frame_support_ne" type="box" pos=".27 .18 .155" size=".055 .045 .055" rgba=".16 .18 .2 1"/>
      <geom name="frame_support_sw" type="box" pos="-.27 -.18 .155" size=".055 .045 .055" rgba=".16 .18 .2 1"/>
      <geom name="frame_support_se" type="box" pos=".27 -.18 .155" size=".055 .045 .055" rgba=".16 .18 .2 1"/>
    </body>

    <!-- Paired silver flanges and dark T-slots make the aluminum extrusion readable. -->
    <body name="assembly_frame" pos="0 0 .235">
      <freejoint/>
      <geom name="frame_rail_north_outer" type="box" pos="0 .242 0" size=".34 .012 .025" rgba=".55 .57 .58 1"/>
      <geom name="frame_rail_north_inner" type="box" pos="0 .218 0" size=".34 .008 .025" rgba=".68 .69 .69 1"/>
      <geom name="frame_rail_north_slot" type="box" pos="0 .229 .026" size=".31 .006 .003" rgba=".08 .09 .1 1" contype="0" conaffinity="0"/>
      <geom name="frame_rail_south_outer" type="box" pos="0 -.242 0" size=".34 .012 .025" rgba=".55 .57 .58 1"/>
      <geom name="frame_rail_south_inner" type="box" pos="0 -.218 0" size=".34 .008 .025" rgba=".68 .69 .69 1"/>
      <geom name="frame_rail_south_slot" type="box" pos="0 -.229 .026" size=".31 .006 .003" rgba=".08 .09 .1 1" contype="0" conaffinity="0"/>
      <geom name="frame_rail_west_outer" type="box" pos="-.327 0 0" size=".013 .205 .025" rgba=".55 .57 .58 1"/>
      <geom name="frame_rail_west_inner" type="box" pos="-.303 0 0" size=".008 .205 .025" rgba=".68 .69 .69 1"/>
      <geom name="frame_rail_west_slot" type="box" pos="-.315 0 .026" size=".006 .18 .003" rgba=".08 .09 .1 1" contype="0" conaffinity="0"/>
      <geom name="frame_rail_east_outer" type="box" pos=".327 0 0" size=".013 .205 .025" rgba=".55 .57 .58 1"/>
      <geom name="frame_rail_east_inner" type="box" pos=".303 0 0" size=".008 .205 .025" rgba=".68 .69 .69 1"/>
      <geom name="frame_rail_east_slot" type="box" pos=".315 0 .026" size=".006 .18 .003" rgba=".08 .09 .1 1" contype="0" conaffinity="0"/>
      <geom name="frame_grip_west" type="box" pos="-.354 0 .006" size=".014 .08 .034" rgba=".15 .17 .18 1"/>
      <geom name="frame_grip_east" type="box" pos=".354 0 .006" size=".014 .08 .034" rgba=".15 .17 .18 1"/>
      <site name="frame_receiver_nw" pos="-.12 .215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
      <site name="frame_receiver_ne" pos="-.04 .215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
      <site name="frame_receiver_sw" pos="-.12 -.215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
      <site name="frame_receiver_se" pos="-.04 -.215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
    </body>

    <body name="parts_tray" pos="-.57 .44 .11">
      <geom name="parts_tray_floor" type="box" size=".25 .29 .01" rgba=".24 .3 .34 1"/>
      <geom name="parts_tray_west_wall" type="box" pos="-.245 0 .035" size=".008 .29 .035" rgba=".19 .24 .28 1"/>
      <geom name="parts_tray_east_wall" type="box" pos=".245 0 .035" size=".008 .29 .035" rgba=".19 .24 .28 1"/>
      <geom name="parts_tray_north_wall" type="box" pos="0 .285 .035" size=".25 .008 .035" rgba=".19 .24 .28 1"/>
      <geom name="parts_tray_south_wall" type="box" pos="0 -.285 .035" size=".25 .008 .035" rgba=".19 .24 .28 1"/>
      <geom name="cross_member_stand_south" type="box" pos=".08 -.20 .041" size=".045 .025 .031" rgba=".16 .18 .2 1"/>
      <geom name="cross_member_stand_north" type="box" pos=".08 .20 .041" size=".045 .025 .031" rgba=".16 .18 .2 1"/>
    </body>

    <!-- At target pose (0, 0, .278), the beam rests on the frame instead of intersecting it. -->
    <body name="cross_member" pos="-.49 .44 .20">
      <freejoint/>
      <geom name="cross_member_flange_left" type="box" pos="-.016 0 0" size=".009 .245 .018" rgba=".56 .58 .59 1" mass=".18" friction="1.2 .2 .02"/>
      <geom name="cross_member_flange_right" type="box" pos=".016 0 0" size=".009 .245 .018" rgba=".68 .69 .69 1" mass=".18" friction="1.2 .2 .02"/>
      <!-- Side-stop pairs retain both grippers during carry without blocking upward withdrawal. -->
      <geom name="cross_member_grip_stop_north_outer" type="box" pos="0 .1525 0" size=".035 .004 .025" rgba=".14 .16 .17 1" mass=".01" friction="2 .2 .03"/>
      <geom name="cross_member_grip_stop_north_inner" type="box" pos="0 .1025 0" size=".035 .004 .025" rgba=".14 .16 .17 1" mass=".01" friction="2 .2 .03"/>
      <geom name="cross_member_grip_stop_south_outer" type="box" pos="0 -.1525 0" size=".035 .004 .025" rgba=".14 .16 .17 1" mass=".01" friction="2 .2 .03"/>
      <geom name="cross_member_grip_stop_south_inner" type="box" pos="0 -.1025 0" size=".035 .004 .025" rgba=".14 .16 .17 1" mass=".01" friction="2 .2 .03"/>
      <geom name="cross_member_slot" type="box" pos="0 0 .019" size=".005 .205 .002" rgba=".08 .09 .1 1" contype="0" conaffinity="0"/>
      <geom name="cross_member_north_plate_mount" type="box" pos="0 .215 .025" size=".076 .024 .007" rgba=".31 .34 .36 1" mass=".015" friction="1.2 .2 .02"/>
      <geom name="cross_member_north_plate_outer" type="box" pos="0 .239 .04" size=".076 .006 .008" rgba=".24 .27 .29 1" mass=".015"/>
      <geom name="cross_member_north_plate_inner" type="box" pos="0 .191 .04" size=".076 .006 .008" rgba=".24 .27 .29 1" mass=".015"/>
      <geom name="cross_member_north_plate_left" type="box" pos="-.071 .215 .04" size=".005 .018 .008" rgba=".24 .27 .29 1" mass=".01"/>
      <geom name="cross_member_north_plate_center" type="box" pos="0 .215 .04" size=".005 .018 .008" rgba=".24 .27 .29 1" mass=".01"/>
      <geom name="cross_member_north_plate_right" type="box" pos=".071 .215 .04" size=".005 .018 .008" rgba=".24 .27 .29 1" mass=".01"/>
      <geom name="cross_member_south_plate_mount" type="box" pos="0 -.215 .025" size=".076 .024 .007" rgba=".31 .34 .36 1" mass=".015" friction="1.2 .2 .02"/>
      <geom name="cross_member_south_plate_outer" type="box" pos="0 -.239 .04" size=".076 .006 .008" rgba=".24 .27 .29 1" mass=".015"/>
      <geom name="cross_member_south_plate_inner" type="box" pos="0 -.191 .04" size=".076 .006 .008" rgba=".24 .27 .29 1" mass=".015"/>
      <geom name="cross_member_south_plate_left" type="box" pos="-.071 -.215 .04" size=".005 .018 .008" rgba=".24 .27 .29 1" mass=".01"/>
      <geom name="cross_member_south_plate_center" type="box" pos="0 -.215 .04" size=".005 .018 .008" rgba=".24 .27 .29 1" mass=".01"/>
      <geom name="cross_member_south_plate_right" type="box" pos=".071 -.215 .04" size=".005 .018 .008" rgba=".24 .27 .29 1" mass=".01"/>
      <site name="cross_member_north_hole_left" pos="-.04 .215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
      <site name="cross_member_north_hole_right" pos=".04 .215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
      <site name="cross_member_south_hole_left" pos="-.04 -.215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
      <site name="cross_member_south_hole_right" pos=".04 -.215 .04" type="cylinder" size=".012 .002" rgba=".07 .08 .09 1"/>
      <site name="cross_member_hole_nw" pos="-.04 .215 -.003" size=".004" rgba=".8 .55 .18 .35"/>
      <site name="cross_member_hole_ne" pos=".04 .215 -.003" size=".004" rgba=".8 .55 .18 .35"/>
      <site name="cross_member_hole_sw" pos="-.04 -.215 -.003" size=".004" rgba=".8 .55 .18 .35"/>
      <site name="cross_member_hole_se" pos=".04 -.215 -.003" size=".004" rgba=".8 .55 .18 .35"/>
    </body>

    <body name="mounting_plate" pos="-.72 .44 .135">
      <freejoint/>
      <geom name="mounting_plate_body" type="box" size=".065 .09 .012" rgba=".48 .5 .52 1" mass=".18" friction="1.2 .2 .02"/>
      <geom name="mounting_plate_boss" type="cylinder" pos="0 0 .02" size=".026 .008" rgba=".22 .24 .25 1" mass=".02"/>
      <site name="mounting_plate_hole" pos="0 0 .031" type="cylinder" size=".009 .002" rgba=".06 .07 .08 1"/>
    </body>

    <body name="fastener_tray" pos=".56 .42 .11">
      <geom name="fastener_tray_floor" type="box" size=".18 .18 .01" rgba=".3 .32 .34 1"/>
      <geom name="fastener_tray_west_wall" type="box" pos="-.175 0 .03" size=".008 .18 .03" rgba=".21 .23 .25 1"/>
      <geom name="fastener_tray_east_wall" type="box" pos=".175 0 .03" size=".008 .18 .03" rgba=".21 .23 .25 1"/>
      <geom name="fastener_tray_north_wall" type="box" pos="0 .175 .03" size=".18 .008 .03" rgba=".21 .23 .25 1"/>
      <geom name="fastener_tray_south_wall" type="box" pos="0 -.175 .03" size=".18 .008 .03" rgba=".21 .23 .25 1"/>
    </body>
    <body name="fastener_1" pos=".50 .36 .152"><freejoint/><geom name="fastener_1_shaft" type="cylinder" size=".007 .025" rgba=".42 .43 .44 1" mass=".012"/><geom name="fastener_1_head" type="cylinder" pos="0 0 .032" size=".015 .007" rgba=".16 .17 .18 1" mass=".006"/></body>
    <body name="fastener_2" pos=".60 .36 .152"><freejoint/><geom name="fastener_2_shaft" type="cylinder" size=".007 .025" rgba=".42 .43 .44 1" mass=".012"/><geom name="fastener_2_head" type="cylinder" pos="0 0 .032" size=".015 .007" rgba=".16 .17 .18 1" mass=".006"/></body>
    <body name="fastener_3" pos=".50 .48 .152"><freejoint/><geom name="fastener_3_shaft" type="cylinder" size=".007 .025" rgba=".42 .43 .44 1" mass=".012"/><geom name="fastener_3_head" type="cylinder" pos="0 0 .032" size=".015 .007" rgba=".16 .17 .18 1" mass=".006"/></body>
    <body name="fastener_4" pos=".60 .48 .152"><freejoint/><geom name="fastener_4_shaft" type="cylinder" size=".007 .025" rgba=".42 .43 .44 1" mass=".012"/><geom name="fastener_4_head" type="cylinder" pos="0 0 .032" size=".015 .007" rgba=".16 .17 .18 1" mass=".006"/></body>`;

export const SHARED_ASSEMBLY1_ASSET_XML = `<mesh name="manual_screwdriver_octagonal_handle" ${octagonalHandleMesh()}/>`;

export const SHARED_ASSEMBLY1_TOOL_XML = `
    <body name="manual_screwdriver" pos="-.53 -.42 .145">
      <joint name="manual_screwdriver_free" type="free" damping=".08"/>
      <geom name="manual_screwdriver_handle" type="mesh" mesh="manual_screwdriver_octagonal_handle" rgba=".48 .19 .07 1" contype="0" conaffinity="0" mass=".001"/>
      <geom name="manual_screwdriver_handle_collision" type="box" pos="-.033 0 0" size=".072 .022 .022" rgba="0 0 0 0" mass=".109" friction="1.6 .25 .03"/>
      <geom name="manual_screwdriver_collar" type="cylinder" fromto=".039 0 0 .066 0 0" size=".015" rgba=".16 .17 .18 1" mass=".02"/>
      <geom name="manual_screwdriver_shaft" type="cylinder" fromto=".066 0 0 .19 0 0" size=".006" rgba=".5 .51 .52 1" mass=".035"/>
      <geom name="manual_screwdriver_tip" type="box" pos=".199 0 0" size=".012 .004 .002" rgba=".2 .21 .22 1" mass=".005"/>
    </body>

    <body name="torque_driver" pos=".53 -.42 .166" euler="90 0 0">
      <freejoint/>
      <geom name="torque_driver_housing" type="capsule" fromto="-.045 0 .064 .055 0 .064" size=".038" rgba=".42 .22 .07 1" mass=".2" friction="1.3 .2 .02"/>
      <geom name="torque_driver_rear_cap" type="box" pos=".055 0 .064" size=".018 .035 .033" rgba=".14 .15 .16 1" mass=".03"/>
      <geom name="torque_driver_gearbox" type="cylinder" fromto="-.045 0 .064 -.082 0 .064" size=".029" rgba=".24 .25 .26 1" mass=".05"/>
      <geom name="torque_driver_selector" type="cylinder" fromto="-.082 0 .064 -.099 0 .064" size=".023" rgba=".1 .11 .12 1" mass=".02"/>
      <geom name="torque_driver_chuck" type="cylinder" fromto="-.099 0 .064 -.132 0 .064" size=".017" rgba=".18 .19 .2 1" mass=".03"/>
      <geom name="torque_driver_bit" type="cylinder" fromto="-.132 0 .064 -.196 0 .064" size=".005" rgba=".5 .51 .52 1" mass=".012"/>
      <geom name="torque_driver_grip" type="capsule" fromto=".015 0 .044 .043 0 -.043" size=".025" rgba=".12 .13 .14 1" mass=".12"/>
      <geom name="torque_driver_trigger" type="box" pos="-.006 -.027 .018" size=".015 .008 .018" euler="-18 0 0" rgba=".62 .33 .09 1" mass=".01"/>
      <geom name="torque_driver_battery" type="box" pos=".047 0 -.078" size=".054 .044 .015" rgba=".1 .11 .12 1" mass=".13"/>
      <geom name="torque_driver_battery_foot" type="box" pos=".047 0 -.095" size=".06 .048 .007" rgba=".2 .21 .22 1" mass=".03"/>
      <geom name="torque_driver_vent_left" type="box" pos=".048 -.036 .074" size=".026 .002 .003" rgba=".05 .06 .07 1" contype="0" conaffinity="0"/>
      <geom name="torque_driver_vent_right" type="box" pos=".048 .036 .074" size=".026 .002 .003" rgba=".05 .06 .07 1" contype="0" conaffinity="0"/>
      <geom name="torque_driver_vent_left_2" type="box" pos=".048 -.036 .062" size=".026 .002 .003" rgba=".05 .06 .07 1" contype="0" conaffinity="0"/>
      <geom name="torque_driver_vent_right_2" type="box" pos=".048 .036 .062" size=".026 .002 .003" rgba=".05 .06 .07 1" contype="0" conaffinity="0"/>
    </body>

    <body name="double_face_hammer" pos=".65 0 .229" euler="0 0 180">
      <freejoint/>
      <geom name="hammer_handle_core" type="box" pos="-.045 0 -.005" size=".105 .014 .014" rgba=".43 .22 .08 1" mass=".1" friction="1.4 .22 .03"/>
      <geom name="hammer_handle_grip" type="box" pos="-.083 0 -.005" size=".073 .021 .018" rgba=".11 .12 .13 1" mass=".12" friction="10 2 1" condim="6"/>
      <geom name="hammer_eye" type="cylinder" fromto=".048 0 0 .102 0 0" size=".021" rgba=".18 .19 .2 1" mass=".08"/>
      <geom name="hammer_cheek" type="box" pos=".075 0 0" size=".032 .03 .025" rgba=".32 .33 .34 1" mass=".18"/>
      <geom name="hammer_face_neck_a" type="cylinder" fromto=".075 -.030 0 .075 -.053 0" size=".019" rgba=".36 .37 .38 1" mass=".04"/>
      <geom name="hammer_striking_face_a" type="cylinder" fromto=".075 -.053 0 .075 -.073 0" size=".027" rgba=".5 .51 .52 1" mass=".08"/>
      <geom name="hammer_face_neck_b" type="cylinder" fromto=".075 .030 0 .075 .053 0" size=".019" rgba=".36 .37 .38 1" mass=".04"/>
      <geom name="hammer_striking_face_b" type="cylinder" fromto=".075 .053 0 .075 .073 0" size=".027" rgba=".5 .51 .52 1" mass=".08"/>
    </body>`;

export const createAssembly1SceneObjects = (includeTorqueDriverCradle = false) => [
  fixedBox('assembly_platform', [1.15, 1.15, .05], [0, 0, .05], [.25, .27, .29, 1]),
  fixedBox('platform_inset', [.82, .82, .006], [0, 0, .106], [.33, .35, .36, 1]),
  fixedBox('handover_pad', [.16, .11, .006], [0, -.48, .112], [.24, .31, .36, 1]),
  fixedBox('tool_mat_powered', [.2, .13, .006], [.53, -.42, .112], [.31, .27, .21, 1]),
  fixedBox('tool_mat_manual', [.2, .13, .006], [-.53, -.42, .112], [.31, .27, .21, 1]),
  fixedBox('tool_mat_hammer', [.16, .2, .01], [.65, 0, .19], [.27, .25, .22, 1]),
  fixedBox('hammer_shelf_support_north', [.025, .035, .037], [.65, .15, .143], [.17, .18, .19, 1]),
  fixedBox('hammer_shelf_support_south', [.025, .035, .037], [.65, -.15, .143], [.17, .18, .19, 1]),
  ...(includeTorqueDriverCradle ? [
    fixedBox('torque_driver_cradle_south', [.20, .008, .012], [.53, -.54, .130], [.17, .18, .19, 1]),
    fixedBox('torque_driver_cradle_north', [.20, .008, .012], [.53, -.30, .130], [.17, .18, .19, 1]),
  ] : []),
];
