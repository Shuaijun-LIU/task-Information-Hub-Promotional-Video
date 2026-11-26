# Piper Assembly1

[Open the simulation](https://shuaijun-liu.github.io/task-Information-Hub-Promotional-Video/)

A standalone extraction of **Piper Assembly1** from
[web-robot-example-0](https://github.com/Shuaijun-LIU/web-robot-example-0/tree/f36aaca).
The page opens directly into the four-arm AgileX PiPER assembly workcell.

The original robot geometry, physics, native coupled grippers, home poses,
0.78 m installation ring, frame, cross-member, mounting plate, fasteners,
screwdriver, powered driver, hammer, and handover station are preserved.

## Controls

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
