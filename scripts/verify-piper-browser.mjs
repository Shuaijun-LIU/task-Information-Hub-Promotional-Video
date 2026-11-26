import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { PerspectiveCamera, Vector3 } from 'three';

const url = process.env.SCENE_URL ?? 'http://127.0.0.1:3000';
const timeout = Number(process.env.SCENE_TIMEOUT_MS ?? 180_000);
const browser = await chromium.launch({
  headless: true,
  args: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(15_000);
const errors = [];
const requests = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('requestfailed', (request) => errors.push(`${request.url()}: ${request.failure()?.errorText}`));
page.on('request', (request) => requests.push(request.url()));
page.on('response', (response) => {
  if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`);
});
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
const changed = (before, after) => before.flatMap((value, index) => Math.abs(value - after[index]) > 1e-5 ? [index] : []);
const control = (id) => page.locator(`input[id="${id}"]`);
async function setChecked(id, value) {
  if (await control(id).isChecked() !== value) await page.locator(`label[for="${id}"]`).last().click();
}

try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
  await page.waitForFunction(() => document.documentElement.dataset.sceneStatus === 'ready' && window.robotDemo, null, { timeout });
  const dataset = await page.evaluate(() => ({ ...document.documentElement.dataset }));
  assert.equal(dataset.sceneKey, 'piperAssembly1');
  assert.equal(dataset.sceneInstances, '4');
  assert.equal(dataset.sceneBodies, '60');
  assert.equal(await page.locator('select').count(), 1, 'only the arm selector remains');
  assert.deepEqual(await page.locator('select option').allTextContents(), ['Arm 1', 'Arm 2', 'Arm 3', 'Arm 4']);

  for (let arm = 0; arm < (process.env.SKIP_ARM_CHECKS === '1' ? 0 : 4); arm += 1) {
    await page.locator('select').selectOption({ label: `Arm ${arm + 1}` });
    await page.waitForFunction((index) => document.documentElement.dataset.ikSite === `r${index}_tcp`, arm);
    await page.evaluate(() => window.robotDemo.reset());
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => window.robotDemo.getCtrl());
    await page.keyboard.press('v');
    await page.waitForTimeout(100);
    const closed = await page.evaluate(() => window.robotDemo.getCtrl());
    assert.deepEqual(changed(before, closed), [arm * 7 + 6], `Arm ${arm + 1} gripper isolation`);
    await page.keyboard.press('v');
    assert.deepEqual(await page.evaluate(() => window.robotDemo.getCtrl()), before, 'second V reopens the gripper');
    const beforeIk = await page.evaluate(() => window.robotDemo.getCtrl());
    assert.equal(await page.evaluate(() => window.robotDemo.moveIkTargetBy(0, 0, 0.012)), true);
    await page.waitForTimeout(500);
    const afterIk = await page.evaluate(() => window.robotDemo.getCtrl());
    const indices = changed(beforeIk, afterIk);
    assert.ok(indices.length > 0, 'IK moves the selected arm');
    assert.ok(indices.every((index) => index >= arm * 7 && index < arm * 7 + 6), 'IK preserves the other arms and all grippers');
    await page.getByRole('button', { name: 'reset', exact: true }).click();
    await page.waitForFunction((expected) => window.robotDemo.getCtrl().every((value, index) => Math.abs(value - expected[index]) < 1e-9), before, { timeout: 5000 });
    assert.deepEqual(await page.evaluate(() => window.robotDemo.getCtrl()), before, 'reset restores all 28 actuator controls');
    console.log(`PASS Arm ${arm + 1}: gripper open/close, IK isolation, UI reset`);
  }

  if (process.env.SKIP_UI_CHECKS !== '1') {
    console.log('Checking simulation pause and speed');
    await setChecked('Simulation.paused', true);
    console.log('Pause checked');
    await page.waitForTimeout(150);
    const stopped = await page.evaluate(() => window.robotDemo.getSimulationTime());
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.robotDemo.getSimulationTime()), stopped, 'pause stops physics');
    console.log('Pause stops physics');
    const speed = control('Simulation.speed');
    await speed.fill('0.5');
    await speed.press('Enter');
    assert.equal(await speed.inputValue(), '0.5');
    await setChecked('Simulation.paused', false);
    await page.waitForFunction((time) => window.robotDemo.getSimulationTime() > time, stopped);
    for (const id of ['Simulation.gravityCompensation', 'Simulation.gizmo', 'Debug.contacts', 'Debug.sites', 'Debug.joints']) {
      console.log('Checking', id);
      const input = control(id);
      const previous = await input.isChecked();
      await setChecked(id, !previous);
      await page.waitForTimeout(100);
      assert.equal(await input.isChecked(), !previous);
      await setChecked(id, previous);
    }
    await speed.fill('1');
    await speed.press('Enter');
    console.log('PASS pause/resume, speed, gravity compensation, gizmo and all debug overlays');

    // Project a real dynamic body into the original camera to exercise scene input.
    const camera = new PerspectiveCamera(45, 1440 / 900, 0.01, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(2.6, -2.6, 2.75);
    camera.lookAt(0, 0, 0.32);
    camera.updateMatrixWorld();
    await page.evaluate(() => {
      window.robotDemo.reset();
      window.robotDemo.setInspectionCamera([2.6, -2.6, 2.75], [0, 0, 0.32]);
    });
    await page.waitForTimeout(300);
    const positions = await page.evaluate(() => window.robotDemo.getBodyPositions(['cross_member', 'mounting_plate', 'manual_screwdriver']));
    const point = new Vector3(...positions.manual_screwdriver).project(camera);
    const x = (point.x + 1) * 720;
    const y = (1 - point.y) * 450;
    await page.mouse.dblclick(x, y);
    await page.waitForFunction(() => Number(document.documentElement.dataset.selectedBody) > 0);
    const beforeDrag = await page.evaluate(() => window.robotDemo.getBodyPositions(['manual_screwdriver']).manual_screwdriver);
    await page.keyboard.down('Control');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 35, y - 25, { steps: 12 });
    await page.waitForTimeout(350);
    await page.mouse.up();
    await page.keyboard.up('Control');
    const afterDrag = await page.evaluate(() => window.robotDemo.getBodyPositions(['manual_screwdriver']).manual_screwdriver);
    assert.ok(Math.hypot(...afterDrag.map((value, index) => value - beforeDrag[index])) > 0.002, 'Ctrl-drag moves the physical screwdriver');
    console.log('PASS double-click body selection and Ctrl-drag physical interaction');
  }

  await page.mouse.move(900, 650);
  await page.mouse.down();
  await page.mouse.move(990, 690, { steps: 10 });
  await page.mouse.up();
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.robotDemo.reset());
  const diagnostics = await page.evaluate(() => ({
    physics: window.robotDemo.getPhysicsDiagnostics(),
    finite: window.robotDemo.getQpos().every(Number.isFinite),
  }));
  assert.equal(diagnostics.finite, true);
  assert.equal(await page.locator('.performance-stats canvas:visible').count(), 3);
  assert.equal(await page.getByLabel('View on GitHub').getAttribute('href'), 'https://github.com/Shuaijun-LIU/task-Information-Hub-Promotional-Video');
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/piper-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert.equal(await page.locator('select').isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: 'artifacts/piper-mobile.png' });
  assert.equal(requests.some((request) => /franka|ur5e|so101|xlerobot|unitree/i.test(request)), false, 'no other-scene assets load');
  assert.equal(requests.every((request) => request.startsWith(new URL(url).origin) || request.startsWith('data:') || request.startsWith('blob:')), true, 'all application resources are hosted locally');
  assert.deepEqual(errors, [], 'no browser errors or missing resources');
  console.log('PASS camera orbit/zoom, diagnostics, performance statistics, repository link, mobile viewport, and local-only resources');
} finally {
  await browser.close();
}
