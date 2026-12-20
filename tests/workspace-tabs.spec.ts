import { expect, test } from '@playwright/test';

for (const stage of ['literature', 'data_search', 'paper_plan', 'paper_figure']) {
  test(`workspace tabs follow available outputs at ${stage}`, async ({ page }) => {
    const projects = await (await page.request.get('/api/projects')).json();
    const project = projects.find((entry: { name: string }) => entry.name === 'battery-study');
    const planned = ['paper_plan', 'paper_figure'].includes(stage);
    await page.route(`**/api/projects/${project.id}`, async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      await route.fulfill({
        response,
        json: {
          ...data,
          status: 'idle',
          pending_questions: [],
          state: {
            ...data.state,
            current_node: stage,
            history: planned ? [{ node: 'paper_plan' }] : [],
          },
          progress: { ...data.progress, current_node: stage },
        },
      });
    });
    await page.route(`**/api/projects/${project.id}/files`, async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      await route.fulfill({
        response,
        json: {
          ...data,
          files: [
            ...data.files.filter(
              (file: { path: string }) => file.path === 'literature/RESEARCH_REPORT.md',
            ),
            ...(stage === 'paper_figure'
              ? [{ path: 'figures/result.png', size: 100, modified: 1, paper_figure: true }]
              : []),
          ],
        },
      });
    });
    await page.goto(`/projects/${project.id}`);
    await expect(page.getByRole('tab', { name: '产物', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: '文献图谱', exact: true })).toHaveCount(
      stage === 'literature' ? 1 : 0,
    );
    await expect(page.getByRole('tab', { name: '绘图布局', exact: true })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: '图片', exact: true })).toHaveCount(
      stage === 'paper_figure' ? 1 : 0,
    );
    if (stage === 'literature') {
      await expect(page.locator('.markdown-reading')).toBeVisible();
      await expect(page.getByLabel('文献研究图谱', { exact: true })).toHaveCount(0);
      await page.getByRole('tab', { name: '文献图谱', exact: true }).click();
      await expect(page.getByLabel('文献研究图谱', { exact: true })).toBeVisible();
      await page.getByRole('tab', { name: '产物', exact: true }).click();
      await expect(page.locator('.markdown-reading')).toBeVisible();
    }
  });
}
