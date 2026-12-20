import { expect, test } from '@playwright/test';

test('reduced motion still enters the workbench when preloading stalls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/projects', () => {});
  await page.goto('/');
  await page.locator('.landing-hero').getByRole('link', { name: '进入工作台' }).click();
  await expect(page).toHaveURL(/\/projects$/, { timeout: 8000 });
  await expect(page.locator('.ct-overlay')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

for (const width of [1512, 755, 390]) {
  test(`landing page charges into the workbench at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('#boot')).toHaveCount(0);
    await expect(page.locator('.landing-eyebrow, .landing-stats')).toHaveCount(0);
    const forecastBounds = await page.locator('.cycle-lab-forecast').evaluate((el) => {
      const box = (el as SVGGraphicsElement).getBBox();
      return { top: box.y, bottom: box.y + box.height };
    });
    expect(forecastBounds.top).toBeGreaterThanOrEqual(0);
    expect(forecastBounds.bottom).toBeLessThanOrEqual(70);

    await expect(
      page.getByRole('heading', { level: 1, name: /从一个研究问题，\s*走完研究的全程。/ }),
    ).toBeVisible();
    await expect(page.getByRole('figure', { name: '电池循环测试示意动画' })).toBeVisible();
    await expect(page.locator('.landing-pipeline li')).toHaveCount(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.waitForTimeout(2600);
    await page.screenshot({ path: `artifacts/landing-${width}.png` });
    // Sections light up as they scroll into view.
    await page.locator('#pipeline').scrollIntoViewIfNeeded();
    await expect(page.locator('.landing-pipeline')).toHaveClass(/is-shown/);
    await page.locator('#features').scrollIntoViewIfNeeded();
    await expect(page.locator('.landing-features')).toHaveClass(/is-shown/);
    for (const section of ['#research-data', '.landing-example']) {
      await page.locator(section).scrollIntoViewIfNeeded();
    }
    await page.waitForTimeout(800);
    await page.screenshot({ path: `artifacts/landing-full-${width}.png`, fullPage: true });
    await page.evaluate(() => scrollTo(0, 0));

    await page.locator('.landing-hero').getByRole('link', { name: '进入工作台' }).click();
    const overlay = page.locator('.ct-overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('.ct-tasks li').filter({ hasText: '研究项目' })).toBeVisible();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `artifacts/landing-charge-${width}.png` });
    await expect(page).toHaveURL(/\/projects$/);
    await expect(overlay).toHaveCount(0);
    await expect(
      page.getByRole('link').filter({ has: page.getByRole('heading', { name: 'battery-study' }) }),
    ).toBeVisible();

    // The rail logo leads back to the landing page.
    if (width > 1000) {
      await page.getByRole('link', { name: 'BatteryScientist 首页' }).click();
      await expect(page).toHaveURL(/\/$/);
    }
  });
}

test('mobile navigation opens, dismisses with Escape and follows section links', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: '打开导航' });
  const navigation = page.getByRole('navigation', { name: '首页导航' });
  await expect(navigation).toBeHidden();
  await toggle.click();
  await expect(navigation).toBeVisible();
  await expect(page.getByRole('button', { name: '关闭导航' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(navigation).toBeHidden();
  await toggle.click();
  await navigation.getByRole('link', { name: 'agentworkflow' }).click();
  await expect(page).toHaveURL(/#pipeline$/);
  await expect(navigation).toBeHidden();
  await expect(page.locator('#pipeline')).toBeInViewport();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('paper cards download complete PDFs without entering the workbench', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const cards = page.locator('#papers .landing-paper-card');
  await expect(cards).toHaveCount(6);
  for (const card of await cards.all()) {
    const href = await card.getAttribute('href');
    const response = await page.request.get(href!);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('application/pdf');
    expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
  }
  const [download] = await Promise.all([page.waitForEvent('download'), cards.first().click()]);
  expect(download.suggestedFilename()).toBe('attribute-routing.pdf');
  expect(await download.failure()).toBeNull();
  await expect(page).toHaveURL(/\/$/);
});
