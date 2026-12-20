import { expect, test } from '@playwright/test';
for (const width of [1055, 390]) {
  test(`data overview keeps previews without selection forms at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 964 });
    const projects = await (await page.request.get('/api/projects')).json();
    const project = projects.find((p: { name: string }) => p.name === 'battery-study');
    await page.route(`**/api/projects/${project.id}`, async (route) => {
      const response = await route.fetch();
      const p = await response.json();
      await route.fulfill({
        response,
        json: {
          ...p,
          state: { ...p.state, current_node: 'data_search', expert_checkpoint: undefined },
          status: 'idle',
          progress: { ...p.progress, current_node: 'data_search' },
        },
      });
    });
    await page.route(`**/api/projects/${project.id}/files`, (route) =>
      route.fulfill({
        json: { files: [{ path: 'data-search/DATA_REPORT.md', size: 100, modified: 1 }] },
      }),
    );
    await page.route(`**/api/projects/${project.id}/file?*`, (route) =>
      route.fulfill({
        json: {
          path: 'data-search/DATA_REPORT.md',
          content: '# 原始数据报告\n\n完整文档保留。',
          kind: 'text',
          editable: true,
          sha256: 'a'.repeat(64),
        },
      }),
    );
    const choices = { version: 1, datasets: {} as Record<string, { role: string }>, notes: '' };
    const hash = '';
    let writes = 0;
    const view = () => ({
      reportExists: true,
      datasets: [
        {
          name: 'HUST',
          description: '报告记录 77 只电芯，待核实全库数量。',
          evidence: [],
          cells: ['a.pkl', 'b.pkl'],
          availability: '可读取样本',
        },
      ],
      sections: [{ title: '本次的输入与输出', content: '历史充电片段 → 后续容量轨迹' }],
      choices,
      sha256: hash,
    });
    await page.route(`**/api/projects/${project.id}/data-overview`, (route) => {
      if (route.request().method() !== 'GET') writes++;
      return route.fulfill({ json: view() });
    });
    await page.route(`**/api/projects/${project.id}/data-sample?*`, (route) =>
      route.fulfill({
        json: {
          points: [
            { cycle: 1, capacity: 1.1, soh: 1.1 },
            { cycle: 2, capacity: 1.05, soh: 1.05 },
            { cycle: 3, capacity: 0.9, soh: 0.9 },
          ],
          nominalCapacity: 1,
          method: '每循环 max(discharge_capacity_in_Ah)',
          dataset: 'HUST',
          cell: 'a.pkl',
        },
      }),
    );
    await page.goto(`/projects/${project.id}`);
    if (width < 700) await page.getByRole('button', { name: '产物工作区', exact: true }).click();
    await expect(page.getByRole('heading', { name: '原始数据报告' })).toBeVisible();
    await page.getByRole('tab', { name: '数据概览', exact: true }).click();
    await expect(
      page.getByRole('img', { name: '真实容量退化轨迹，展示观测区间与后续目标区间' }),
    ).toBeVisible();
    await expect(page.locator('.dataset-actions .ant-select')).toHaveCount(0);
    await expect(page.locator('.data-decisions')).toHaveCount(0);
    await expect(page.getByText('数据集对比', { exact: true })).toHaveCount(0);
    await expect(page.getByText('说明直接来自 DATA_REPORT.md', { exact: false })).toHaveCount(0);
    await expect(page.getByText('拖动仅帮助理解任务', { exact: false })).toHaveCount(0);
    await expect(
      page.getByText('每循环 max(discharge_capacity_in_Ah)', { exact: false }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: '保存数据选择' })).toHaveCount(0);
    await expect(page.locator('.data-overview').getByRole('textbox')).toHaveCount(0);
    const slider = page.getByRole('slider', { name: '观测区间占比' });
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '21');
    await page.locator('.data-curve .ant-select').click();
    await page.locator('.ant-select-item-option').filter({ hasText: 'SOH' }).click();
    await expect(page.locator('.data-curve .ant-select-selection-item')).toContainText('SOH');
    await page.getByRole('button', { name: '查看样本', exact: true }).click();
    await expect(
      page.getByRole('img', { name: '真实容量退化轨迹，展示观测区间与后续目标区间' }),
    ).toBeInViewport();
    expect(writes).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await page.screenshot({ path: `artifacts/data-overview-${width}.png`, fullPage: true });
  });
}
