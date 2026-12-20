import { expect, test } from '@playwright/test';

const node = (id: string, category: string, title: string, path = `${category}/${id}.md`) => ({
  id,
  category,
  title,
  path,
  excerpt: '',
  tags: [],
  modified: 0,
});

test('large graph stays bounded and search renders the requested paper', async ({ page }) => {
  const nodes = Array.from({ length: 10000 }, (_, i) => node(`paper:${i}`, 'papers', `论文 ${i}`));
  nodes[9999].title = '远处唯一的目标文章';
  await page.route('**/api/libraries/paradigms/graph', (route) =>
    route.fulfill({ json: { available: true, truncated: false, nodes, edges: [] } }),
  );
  await page.goto('/libraries/paradigms');
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  expect(await page.locator('.react-flow__node').count()).toBeLessThanOrEqual(160);
  await page.getByLabel('搜索图谱', { exact: true }).fill('远处唯一');
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  await expect(page.locator('.react-flow__node')).toContainText('远处唯一的目标文章');
  await page.getByLabel('搜索图谱', { exact: true }).fill('完全不存在');
  await expect(page.locator('.react-flow__node')).toHaveCount(0);
});

test('paper children expand on demand and edges expose evidence', async ({ page }) => {
  const nodes = [
    node('paper:example', 'papers', '时序预测范式', 'papers/example.md'),
    node('idea:example', 'ideas', '跨电芯迁移思路', 'ideas/example.md'),
    node('exp:one', 'experiments', 'Paper-reported: 寿命预测实验'),
  ];
  const edges = [
    {
      source: 'idea:example',
      target: 'paper:example',
      type: 'inspired_by',
      evidence: '方法来自跨电芯迁移研究。',
    },
    {
      source: 'idea:example',
      target: 'exp:one',
      type: 'tested_by',
      evidence: '论文中的留出电芯实验。',
    },
  ];
  await page.route('**/api/libraries/paradigms/graph', (route) =>
    route.fulfill({ json: { available: true, truncated: false, nodes, edges } }),
  );
  await page.goto('/libraries/paradigms?path=papers%2Fexample.md');
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '全部', exact: true }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  await expect(
    page.locator('.react-flow__node').filter({ hasText: '论文实验：寿命预测实验' }),
  ).toBeVisible();
  await page.locator('.react-flow__edge-interaction').first().click({ force: true });
  await expect(page.getByLabel('关系依据', { exact: true })).toContainText(
    /方法来自跨电芯迁移研究。|论文中的留出电芯实验。/,
  );
  await page.getByRole('button', { name: '关闭依据' }).click();
  await page.getByRole('button', { name: '返回论文总览' }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  await page.locator('.react-flow__node').click();
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '展开思路和实验' }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  await page.getByRole('button', { name: '收起思路和实验' }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
});
