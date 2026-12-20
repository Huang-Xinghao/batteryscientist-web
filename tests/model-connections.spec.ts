import { expect, test, type Page } from '@playwright/test';

async function setup(page: Page, conflict = false) {
  let stored = {
    version: 1,
    revision: 'revision-1',
    default: 'production',
    source: 'environment',
    activation: 'New clients use updated settings',
    roles: {},
    profiles: [
      {
        id: 'production',
        name: '当前服务器连接',
        protocol: 'openai_chat',
        base_url: 'https://www.micuapi.ai/v1',
        model: 'gpt-6.1-sol',
        api_key_env: 'BATTERYSCIENTIST_API_KEY',
        has_api_key: true,
        timeout: 120,
        stream: true,
      },
    ],
  };
  const saves: Record<string, unknown>[] = [];
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ json: { enabled: false, authenticated: true } }),
  );
  await page.route('**/api/health', (route) =>
    route.fulfill({
      json: {
        status: 'ok',
        runtime: '/env/bin/python',
        project_roots: ['/projects'],
        concurrency: 1,
        nodes: [],
      },
    }),
  );
  await page.route('**/api/model-connections', async (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      saves.push(body);
      if (conflict)
        return route.fulfill({
          status: 409,
          json: { detail: '模型配置已被更新，请保留草稿并加载最新配置后合并' },
        });
      stored = {
        ...stored,
        ...body,
        revision: 'revision-2',
        source: 'file',
        profiles: body.profiles.map((p: Record<string, unknown>) => {
          const clean = { ...p };
          delete clean.api_key;
          return { ...clean, has_api_key: true };
        }),
      };
    }
    await route.fulfill({ json: stored });
  });
  await page.route('**/api/model-connections/test', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({
      json: {
        ok: true,
        message: '工具调用与结果续接成功',
        elapsed_seconds: 1.2,
      },
    });
  });
  await page.goto('/settings');
  await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('gpt-6.1-sol');
  return { saves };
}

test('loads production values, saves blank key without clearing it and tests tools', async ({
  page,
}) => {
  const { saves } = await setup(page);
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('');
  await page.getByLabel('连接名称', { exact: true }).fill('我的研究模型');
  await expect(page.getByRole('button', { name: '测试文本', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(page.getByText('配置已保存。')).toBeVisible();
  expect((saves[0].profiles as Record<string, unknown>[])[0].api_key).toBeUndefined();
  expect((saves[0].profiles as Record<string, unknown>[])[0].api_key_env).toBe(
    'BATTERYSCIENTIST_API_KEY',
  );
  await page.getByRole('button', { name: '测试工具调用', exact: true }).click();
  await expect(page.getByText('正在验证工具调用与工具结果续接…')).toBeVisible();
  await expect(page.getByText('工具调用与结果续接成功', { exact: true })).toBeVisible();
  await page.screenshot({
    path: 'artifacts/model-settings-desktop.png',
    fullPage: true,
  });
});

test('409 keeps draft and key; reload requires explicit confirmation', async ({ page }) => {
  await setup(page, true);
  await page.getByLabel('连接名称', { exact: true }).fill('保留我的草稿');
  await page.getByLabel('API Key', { exact: true }).fill('test-key-not-a-real-secret');
  await page.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(page.getByText('模型配置已被更新，请保留草稿并加载最新配置后合并')).toBeVisible();
  await expect(page.getByLabel('连接名称', { exact: true })).toHaveValue('保留我的草稿');
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue(
    'test-key-not-a-real-secret',
  );
  await page.getByRole('button', { name: '重新加载', exact: true }).click();
  await expect(page.getByText('将放弃所有未保存的修改。')).toBeVisible();
  await page.getByRole('button', { name: /取\s*消/ }).click();
  await expect(page.getByLabel('连接名称', { exact: true })).toHaveValue('保留我的草稿');
});

test('adds, switches and removes a connection, with a usable narrow layout', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: '添加连接', exact: true }).click();
  await page.getByLabel('连接名称', { exact: true }).fill('自定义 Claude');
  await page.getByLabel('服务地址', { exact: true }).fill('https://models.example/v1');
  await page.getByLabel('模型名称', { exact: true }).fill('custom-alias');
  await page.getByText('高级参数', { exact: true }).click();
  await page
    .locator('.ant-select')
    .filter({
      has: page.getByRole('combobox', { name: '接口协议', exact: true }),
    })
    .click();
  await page.getByText('Anthropic Messages', { exact: true }).click();
  await page.getByRole('button', { name: /当前服务器连接.*gpt-6.1-sol/ }).click();
  await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('gpt-6.1-sol');
  await page.getByRole('button', { name: /自定义 Claude.*custom-alias/ }).click();
  await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('custom-alias');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: '保存配置', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.screenshot({
    path: 'artifacts/model-settings-mobile.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: '删除当前连接', exact: true }).click();
  await page.getByRole('button', { name: /^删\s*除$/ }).click();
  await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('gpt-6.1-sol');
});

test('save-and-test uses the returned revision and clears draft key before testing', async ({
  page,
}) => {
  const { saves } = await setup(page);
  const tests: Record<string, unknown>[] = [];
  await page.route('**/api/model-connections/test', (route) => {
    tests.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true, message: '新配置工具测试成功' } });
  });
  await page.getByLabel('连接名称', { exact: true }).fill('保存测试');
  await page.getByRole('button', { name: '保存并测试', exact: true }).click();
  await expect(page.getByText('新配置工具测试成功', { exact: true })).toBeVisible();
  expect(saves).toHaveLength(1);
  expect(tests).toEqual([{ revision: 'revision-2', profile_id: 'production', kind: 'tools' }]);
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('');
});

test('failed save never tests the old configuration and inline validation points to fields', async ({
  page,
}) => {
  await setup(page, true);
  const tests: unknown[] = [];
  await page.route('**/api/model-connections/test', (route) => {
    tests.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.getByLabel('模型名称', { exact: true }).fill('');
  await page.getByRole('button', { name: '保存并测试', exact: true }).click();
  await expect(page.getByText('请填写模型名称', { exact: true })).toBeVisible();
  expect(tests).toHaveLength(0);
  await page.getByLabel('模型名称', { exact: true }).fill('new-model');
  await page.getByRole('button', { name: '保存并测试', exact: true }).click();
  await expect(page.getByText('模型配置已被更新，请保留草稿并加载最新配置后合并')).toBeVisible();
  expect(tests).toHaveLength(0);
});

test('leaving settings protects unsaved edits and cancel preserves the draft', async ({ page }) => {
  await setup(page);
  await page.getByLabel('连接名称', { exact: true }).fill('未保存配置');
  await page.getByRole('link', { name: '研究项目', exact: true }).click();
  await expect(page.getByRole('dialog').filter({ hasText: '模型配置尚未保存' })).toBeVisible();
  await page.getByRole('button', { name: '继续编辑', exact: true }).click();
  await expect(page.getByLabel('连接名称', { exact: true })).toHaveValue('未保存配置');
  await expect(page).toHaveURL(/\/settings$/);
});
