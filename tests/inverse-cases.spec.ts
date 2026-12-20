import { expect, test } from '@playwright/test';

test('recent simulation leads the list and shares progress with the workbench', async ({
  page,
}) => {
  await page.setViewportSize({ width: 977, height: 964 });
  await page.route('**/api/projects', async (route) => {
    const response = await route.fetch();
    const projects = await response.json();
    const item = projects.find((entry: { name: string }) => entry.name === 'battery-study');
    item.created_at = '2099-01-01T00:00:00Z';
    item.status = 'completed';
    item.state.history = [];
    item.progress.inverse = {
      prefix: '',
      target: true,
      evaluations: 28,
      successful: 28,
      best_rmse_v: 0.001,
      holdout: true,
      validated: true,
      delivered: true,
    };
    item.progress.calibration = {
      target: [
        [0, 4],
        [60, 3.9],
      ],
      initial: [
        [0, 4.1],
        [60, 4],
      ],
      fitted: [
        [0, 4],
        [60, 3.91],
      ],
      template: 'Chen2020',
      evaluations: 28,
      budget: 30,
      iteration: 27,
      rmse: 1,
      best: 1,
      coverage: 1,
      submitted: true,
      hypothesis: '检验颗粒半径',
      changes: { 'Radius [m]': [5e-6, 7e-6] },
      validation: { voltage_rmse_v: 0.002, target_coverage: 1 },
    };
    await page.route(`**/api/projects/${item.id}`, (route) => route.fulfill({ json: item }));
    await route.fulfill({ json: projects });
  });
  await page.goto('/projects');
  const first = page.locator('.project-card').first();
  await expect(first).toContainText('参数辨识');
  await expect(first).toContainText('5/5');
  await first.click();
  await expect(page.locator('.charge-track')).toContainText('已评估 28 次');
  await page.getByRole('button', { name: '展开研究进度' }).click();
  await expect(page.locator('.charge-stage')).toHaveCount(5);
  await expect(page.locator('.charge-groups')).toHaveText('实验 Agent');
  await page.getByRole('button', { name: '产物工作区' }).click();
  await page.getByRole('tab', { name: '仿真辨识' }).click();
  const panel = page.getByRole('region', { name: '参数辨识详情' });
  await expect(panel.locator('polyline')).toHaveCount(3);
  await expect(panel).toContainText('检验颗粒半径');
  await expect(panel).toContainText('2.00 mV');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('parameter estimation uses the main research entry only', async ({ page }) => {
  await page.goto('/projects');
  await expect(page.getByRole('button', { name: '开始研究' })).toBeVisible();
  await expect(page.getByRole('button', { name: '选择目标曲线' })).toHaveCount(0);
  await expect(page.locator('.inverse-demo-entry')).toHaveCount(0);
});
