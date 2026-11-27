# PiPER Scenes

[Scene 1 — Piper Assembly1](https://shuaijun-liu.github.io/task-Information-Hub-Promotional-Video/) · [Scene 2 — Green Corner Table](https://shuaijun-liu.github.io/task-Information-Hub-Promotional-Video/scene2/)

A standalone extraction of **Piper Assembly1** from
[web-robot-example-0](https://github.com/Shuaijun-LIU/web-robot-example-0/tree/f36aaca).
The page opens directly into the four-arm AgileX PiPER assembly workcell.

The original robot geometry, physics, native coupled grippers, home poses,
0.78 m installation ring, frame, cross-member, mounting plate, fasteners,
screwdriver, powered driver, hammer, and handover station are preserved.

## Scene 2 — Green Corner Table

Four PiPER arms sit at the four corners of a compact table with a dark-green
top and silver-gray frame. It retains the original ground and lobby background
while removing the assembly parts and tools. It opens in the
manufacturer's folded zero pose, with corrected joint limits and frame
calibration, bounded IK, and a black/silver-gray material palette based on
manufacturer photographs. Controls are shared with Scene 1.

The photo-referenced Red Birdie plush starts inside its own separate carton on
the tabletop. Package controls release the folding tongue before raising the
lid, and close/reseat it in reverse order. Close views show the reconstructed
closure and articulated braided handles. Both objects support physical dragging;
reset restores the packed state. [Asset details](public/assets/red-birdie/README.md).

Select **Play four-arm unboxing** for the staged motion replay. Arms 1 and 3
brace the carton, Arm 4 opens it, and Arm 2 lifts the plush by its crest. After
the empty lid closes, Arms 1, 3 and 4 receive the plush on open fingers. Arm 2
releases the crest and joins from below for the final lift over the table center.
Pause, scrub, step between stages, or disable the follow camera to orbit freely.
**Exit demo** returns to the folded home pose and the packed carton.

The playback uses joint-limited MuJoCo inverse kinematics and scripted carton
and grasp poses. Starting at the handoff, the recorded plush pose comes from
gravity and contact with the prescribed fingertip motion. This is a motion
replay with a simulated support phase. The two-sided brace and crest pickup
are choreographed. Rebuild the trajectory on CPU with:

```bash
uv run --with 'mujoco==3.3.7' --with scipy python scripts/plan-red-birdie-demo.py
```

[Model sources, joint audit and color reference](docs/piper-scene2-model-audit.md).
Use `npm run verify:scene2` with the preview server running, or set `SCENE_URL`
to the deployed Scene 2 URL.

## Controls

- **Scene switcher:** use the two scene tabs at the top of either page (bottom on smaller screens). The active scene is highlighted.
- **Control target:** select Arm 1–4. Each arm has independent controls.
- **Drag the IK gizmo:** move or rotate the selected arm's end effector.
- **V:** toggle the selected gripper.
- **Mouse:** orbit, pan, and zoom the camera.
- **Ctrl/Cmd + click:** physically drag a body.
- **Double-click:** select and highlight a body.
- **Simulation:** pause, adjust speed (0.1–3×), toggle gravity compensation,
  show/hide the IK gizmo, and reset the complete scene.
- **Debug:** display contacts, sites, and joints.
- **Scene performance:** FPS, frame time, and memory statistics.

## Run and verify

Use Node.js 22.12 or later.

```bash
npm ci
npm run dev
```

```bash
npm test
npm run typecheck
npm run build:pages
```

With the dev or preview server running, browser verification checks all four
grippers and IK targets, control isolation, reset, pause/resume, speed,
gravity compensation, debug overlays, selection, physical dragging, camera
controls, and mobile layout:

```bash
npm run verify:browser
```

Browser checks use Playwright Chromium with software rendering. Set `SCENE_URL`
to test another server or the deployed page. Screenshots are saved to the
ignored `artifacts/` directory.

## Deployment and sources

Pushes to `main` run the verification and GitHub Pages deployment workflow.
The production base path is `/task-Information-Hub-Promotional-Video/`.

PiPER model and meshes are included locally from
[MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie/tree/main/agilex_piper)
under the [MIT license](public/assets/piper-assembly1/robots/piper/LICENSE).
See [third-party notices](public/assets/piper-assembly1/THIRD_PARTY_NOTICES.md).
The assembly workcell, controls, and application are extracted from the source
project at commit `f36aaca`; unrelated scenes and their assets are omitted.
