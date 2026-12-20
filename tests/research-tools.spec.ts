import { expect, test, type Page } from '@playwright/test';

async function openProject(page: Page) {
  await page.goto('/projects');
  await page.locator('a.project-card').filter({ hasText: 'battery-study' }).first().click();
}

test('references and command suggestions insert without sending', async ({ page }) => {
  await page.goto('/projects');
  const input = page.getByLabel('研究问题', { exact: true });
  await page.route('**/api/datasets', (route) =>
    route.fulfill({ json: [{ name: 'Tongji', samples: 130 }, { name: 'HUST', samples: 77 }] }),
  );
  await input.fill('使用@tong');
  await page
    .getByRole('option', { name: /130 个样本.*Tongji/ })
    .first()
    .click();
  await expect(input).toHaveValue('使用@Tongji ');
  await input.pressSequentially('/experiment');
  await input.press('Enter');
  await expect(input).toHaveValue(/设计对照实验/);
  await openProject(page);
  const feedback = page.getByLabel('专家反馈', { exact: true });
  await feedback.fill('@');
  await expect(page.getByRole('listbox', { name: '选择数据集' }).getByRole('option')).toHaveCount(2);
  await feedback.fill('@hu');
  await feedback.press('Enter');
  await expect(feedback).toHaveValue('@HUST ');
});

async function openSource(page: Page) {
  await openProject(page);
  await page.getByRole('combobox', { name: '选择项目文件' }).fill('paper/main.tex');
  await page.locator('.directory-file').filter({ hasText: 'main.tex' }).click();
  await expect(page.locator('.latex-source .monaco-editor').first()).toBeVisible();
}

test('compile isolated paper draft, jump in both directions and review suggestions', async ({
  page,
}) => {
  await openSource(page);
  await page.getByText('编译预览', { exact: true }).click();
  await expect(page.getByText(/草稿预览/)).toBeVisible();
  const editor = page.locator('.monaco-editor').first();
  await editor.click();
  await page.keyboard.press('Control+Home');
  for (let count = 0; count < 3; count++) await page.keyboard.press('ArrowDown');
  await page.getByText('定位 PDF', { exact: true }).click();
  await expect(page.locator('.paper-sync-marker')).toBeAttached();
  await page.keyboard.press('Control+Home');
  const sync = page.waitForResponse((response) => response.url().includes('/sync?page='));
  const text = page.locator('.paper-pdf-text').getByText('Research paper', { exact: true });
  await text.dblclick();
  expect((await sync).ok()).toBeTruthy();
  await expect(page.locator('.paper-editor-status')).toContainText('第 4 行');
  await page.route('**/paper/revise', (route) =>
    route.fulfill({ json: [{ before: 'Research paper', after: 'Battery manuscript' }] }),
  );
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.getByText('AI 修改选区').click();
  await page.getByText('生成建议').click();
  await page.getByText('采用修改 1').click();
  await page.getByText('应用所选修改').click();
  await expect(page.locator('.paper-sync-state')).toContainText('未保存');
  await page.getByRole('button', { name: '撤销编辑' }).click();
  await expect(page.locator('.paper-sync-state')).toContainText('已同步');
});

test('automatic compilation locates draft errors and offers a repair', async ({ page }) => {
  await openSource(page);
  await page.locator('.monaco-editor').first().click();
  await page.keyboard.press('Control+Home');
  for (let count = 0; count < 3; count++) await page.keyboard.press('ArrowDown');
  await page.keyboard.insertText('\\invalidDraftCommand ');
  await page.getByText('自动编译', { exact: true }).click();
  await page.getByText('paper/main.tex:4', { exact: true }).click();
  await expect(page.locator('.paper-editor-status')).toContainText('第 4 行');
  await page.getByText('AI 建议修复').click();
  await expect(page.getByLabel('修改要求')).toHaveValue(/修复第 4 行/);
  await expect(page.locator('.paper-selection')).toContainText('invalidDraftCommand');
});

test('monitor queries only while experiment tab is visible', async ({ page }) => {
  let calls = 0;
  await page.route('**/api/projects/*/files', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.files.push({ path: 'experiment-queue-state.json', size: 100, modified: 1 });
    await route.fulfill({ response, json: body });
  });
  await page.route('**/file?path=experiment-queue-state.json', (route) =>
    route.fulfill({
      json: {
        content: JSON.stringify({ jobs: [{ id: 'baseline', status: 'running', gpu_index: 0 }] }),
      },
    }),
  );
  await page.route('**/execution/monitor?*', (route) => {
    calls++;
    return route.fulfill({
      json: {
        devices: [{ index: 0, name: 'Test GPU', utilization: 73, used: 2200, total: 8192 }],
        points: [
          { epoch: 1, loss: 0.2 },
          { epoch: 2, loss: 0.1 },
        ],
        log: 'Epoch 2 loss 0.1',
      },
    });
  });
  await openProject(page);
  const tab = page.getByRole('tab', { name: '实验执行' });
  await expect(tab).toBeVisible();
  expect(calls).toBe(0);
  await tab.click();
  await expect(page.getByText(/利用率 73%/)).toBeVisible();
  await expect(page.getByRole('img', { name: 'Loss 训练曲线' })).toBeVisible();
  await page.getByRole('tab', { name: '产物', exact: true }).click();
  await expect(page.locator('.execution-monitor')).toHaveCount(0);
});
