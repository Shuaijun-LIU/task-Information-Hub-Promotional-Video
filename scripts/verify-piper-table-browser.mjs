import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { PIPER_TABLE_LAYOUT } from '../src/piperTableLayout.js';

const url = process.env.SCENE_URL ?? 'http://127.0.0.1:4176/task-Information-Hub-Promotional-Video/scene2/';
const reference = JSON.parse(await readFile(new URL('../test/fixtures/piper-official-kinematics.json', import.meta.url)));
const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20_000);
const errors = [];
const requests = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('requestfailed', (request) => errors.push(`${request.url()}: ${request.failure()?.errorText}`));
page.on('response', (response) => { if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`); });
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
page.on('request', (request) => requests.push(request.url()));
const getCtrl = () => page.evaluate(() => window.robotDemo.getCtrl());
const zero = Array(28).fill(0);
const changed = (before, after) => before.flatMap((value, index) => Math.abs(value - after[index]) > 1e-5 ? [index] : []);
const selectArm = async (arm) => {
  await page.locator('select').selectOption({ label: `Arm ${arm + 1}` });
  await page.waitForFunction((index) => document.documentElement.dataset.ikSite === `r${index}_tcp`, arm);
};

try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.documentElement.dataset.sceneStatus === 'ready' && window.robotDemo && document.documentElement.dataset.ikSite, null, { timeout: 180_000 });
  const state = await page.evaluate(() => ({ ...document.documentElement.dataset }));
  assert.equal(state.sceneKey, 'piperTable');
  assert.equal(state.sceneInstances, '4');
  assert.equal(state.sceneBodies, '40');
  await page.waitForFunction(() => document.documentElement.dataset.presentationStatus === 'ready');
  assert.deepEqual(await getCtrl(), zero, 'all four arms start at the official folded zero with closed grippers');
  const names = Array.from({ length: 4 }, (_, arm) => reference.joints.map(({ name }) => `r${arm}_${name}`)).flat();
  const settings = await page.evaluate((joints) => window.robotDemo.getJointSettings(joints), names);
  settings.forEach((joint, index) => {
    assert.deepEqual(joint.range, reference.joints[index % 6].range);
    assert.deepEqual(joint.axis, [0, 0, 1]);
  });
  console.log('PASS official folded zero, four corner mounts, and all 24 revolute joint limits/axes');

  for (let arm = 0; arm < 4; arm += 1) {
    await selectArm(arm);
    const before = await getCtrl();
    await page.keyboard.press('v');
    const open = await getCtrl();
    assert.deepEqual(changed(before, open), [arm * 7 + 6]);
    assert.equal(open[arm * 7 + 6], 0.035);
    await selectArm((arm + 1) % 4);
    assert.deepEqual(await getCtrl(), open, 'selecting another arm preserves the open gripper');
    await selectArm(arm);
    assert.deepEqual(await getCtrl(), open, 'returning to the arm preserves its gripper state');
    await page.keyboard.press('v');
    assert.deepEqual(await getCtrl(), zero);
    assert.equal(await page.evaluate(() => window.robotDemo.moveIkTargetBy(0, 0, 0.012)), true);
    await page.waitForFunction((index) => window.robotDemo.getCtrl().slice(index * 7, index * 7 + 6).some((value) => Math.abs(value) > 1e-5), arm);
    const afterIk = await getCtrl();
    assert.ok(changed(zero, afterIk).every((index) => index >= arm * 7 && index < arm * 7 + 6), 'only the selected arm moves');
    for (let joint = 0; joint < 6; joint += 1) {
      const value = afterIk[arm * 7 + joint], [low, high] = reference.joints[joint].range;
      assert.ok(value >= low && value <= high, `bounded IK: Arm ${arm + 1}/J${joint + 1}`);
    }
    await page.getByRole('button', { name: 'reset', exact: true }).click();
    await page.waitForFunction(() => window.robotDemo.getCtrl().every((value) => value === 0));
    console.log(`PASS Arm ${arm + 1}: gripper open/close, state-preserving target switches, bounded IK, full reset`);
  }

  await page.locator('label[for="Simulation.paused"]').last().click();
  await page.waitForTimeout(200);
  const time = await page.evaluate(() => window.robotDemo.getSimulationTime());
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.robotDemo.getSimulationTime()), time);
  await page.locator('label[for="Simulation.paused"]').last().click();
  await page.waitForFunction((before) => window.robotDemo.getSimulationTime() > before, time);
  await selectArm(0);
  await page.evaluate(() => window.robotDemo.reset());
  assert.ok(await page.evaluate(() => window.robotDemo.getQpos().every(Number.isFinite)));
  const mounts = await page.evaluate(() => window.robotDemo.getBodyPositions(['r0_base_link', 'r1_base_link', 'r2_base_link', 'r3_base_link']));
  assert.deepEqual(Object.values(mounts), PIPER_TABLE_LAYOUT.mounts.map(({ position }) => position));
  assert.equal(await page.locator('.performance-stats canvas:visible').count(), 3);
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/piper-scene2-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert.ok(await page.locator('select').isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: 'artifacts/piper-scene2-mobile.png' });
  assert.ok(requests.every((request) => request.startsWith(new URL(url).origin) || request.startsWith('data:') || request.startsWith('blob:')));
  assert.deepEqual(errors, []);
  console.log('PASS pause/resume, exact mounting positions, finite dynamics, desktop/mobile views and all local resources');
} finally {
  await browser.close();
}
