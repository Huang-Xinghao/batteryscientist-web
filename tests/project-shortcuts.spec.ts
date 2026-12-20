import { expect, test } from '@playwright/test';

test('project shortcuts search, pin, switch and restore the rail', async ({ page }) => {
  await page.goto('/projects');
  const rail = page.getByRole('complementary', { name: '主导航' });
  const search = rail.getByRole('searchbox');
  const fixture = rail.getByRole('link', { name: 'battery-study', exact: true });
  await expect(fixture).toBeVisible();
  await search.fill('nonexistent-project-xyz');
  await expect(fixture).toBeHidden();
  await search.fill('跨电芯泛化');
  await rail.getByRole('button', { name: '置顶 battery-study' }).click();
  await page.reload();
  await expect(rail.getByText('置顶研究')).toBeVisible();
  await fixture.click();
  await expect(page.getByRole('region', { name: '研究对话' })).toBeVisible();
  await rail.getByRole('button', { name: '收起侧栏' }).click();
  await page.reload();
  await expect(search).toBeHidden();
  await rail.getByRole('button', { name: '展开侧栏' }).click();
  await rail.getByRole('link', { name: '新建研究' }).click();
  await expect(page.getByLabel('研究问题', { exact: true })).toBeFocused();
});
