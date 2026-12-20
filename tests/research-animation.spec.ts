import { expect, test } from '@playwright/test';

test('workflow packet moves, pauses in place, resumes and pauses off screen', async ({ page }) => {
  await page.goto('/');
  const figure = page.getByRole('figure', { name: '科研工作流动态示意图' });
  const packet = figure.locator('.pkt');
  await expect(figure).toHaveAttribute('data-motion', 'playing');
  const position = () => packet.getAttribute('transform');
  await expect.poll(position).not.toBeNull();
  const first = await position();
  await expect.poll(position, { timeout: 8000 }).not.toBe(first);
  await page.getByRole('button', { name: '暂停研究流程动画' }).click();
  await expect(figure).toHaveAttribute('data-motion', 'paused');
  const stopped = await position();
  await page.waitForTimeout(350);
  expect(await position()).toBe(stopped);
  await page.getByRole('button', { name: '播放研究流程动画', exact: true }).click();
  await expect(figure).toHaveAttribute('data-motion', 'playing');
  await expect.poll(position, { timeout: 8000 }).not.toBe(stopped);
  await page.locator('#features').scrollIntoViewIfNeeded();
  await expect(figure).toHaveAttribute('data-motion', 'paused');
  await page.evaluate(() => scrollTo(0, 0));
  await expect(figure).toHaveAttribute('data-motion', 'playing');
  await page.getByRole('button', { name: '暂停研究流程动画' }).click();
  await page.getByRole('button', { name: '重新播放研究流程动画' }).click();
  await expect(figure).toHaveAttribute('data-motion', 'playing');
  await expect(figure.locator('.st-q')).toHaveClass(/on/);
});

test('reduced motion preserves the full scientific illustration without autoplay', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const figure = page.getByRole('figure', { name: '科研工作流动态示意图' });
  await expect(figure).toHaveAttribute('data-motion', 'reduced');
  await expect(figure.locator('svg.hero-art')).toBeVisible();
  await expect(figure.locator('.st')).toHaveCount(5);
  await expect(figure.locator('.pkt')).toBeHidden();
  await expect(page.getByRole('button', { name: '暂停研究流程动画' })).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(figure).toHaveAttribute('data-motion', 'playing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(figure).toHaveAttribute('data-motion', 'reduced');
});

for (const width of [1512, 857, 390]) {
  test(`scientific figure fits and retains the five stations at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const figure = page.getByRole('figure', { name: '科研工作流动态示意图' });
    await figure.scrollIntoViewIfNeeded();
    await expect(figure.locator('svg.hero-art')).toBeVisible();
    const bounds = await figure.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForTimeout(2800);
    await figure.screenshot({ path: `artifacts/scientific-workflow-${width}.png` });
    expect(errors).toEqual([]);
  });
}
