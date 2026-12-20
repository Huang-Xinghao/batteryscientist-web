import { expect, test } from '@playwright/test';

for (const status of ['awaiting_user', 'completed']) {
  test(`finished paper ${status} has an accurate review action`, async ({ page }) => {
    const projects = await (await page.request.get('/api/projects')).json();
    const fixture = projects.find((entry: { name: string }) => entry.name === 'battery-study');
    await page.route(`**/api/projects/${fixture.id}`, async (route) => {
      const response = await route.fetch();
      const project = await response.json();
      await route.fulfill({
        response,
        json: {
          ...project,
          status,
          pending_questions: [],
          state: {
            ...project.state,
            status,
            mode: 'expert',
            current_node: 'paper_compile',
            paper_status: 'pdf_ready',
            expert_checkpoint: {
              node: 'paper_compile',
              report: 'paper/main.pdf',
              files: ['paper/main.pdf'],
              summary: '修订稿已编译，请验收。',
              questions: [],
            },
          },
        },
      });
    });
    await page.goto(`/projects/${fixture.id}`);
    await expect(page.getByRole('button', { name: '确认并继续', exact: true })).toHaveCount(0);
    if (status === 'awaiting_user') {
      await expect(page.getByRole('button', { name: '确认当前产物', exact: true })).toBeVisible();
      await expect(page.locator('.composer-hint')).toContainText('产物已生成，等待你的验收');
      await page.getByRole('textbox', { name: '专家反馈', exact: true }).fill('请调整摘要');
      await expect(page.getByRole('button', { name: '提交审阅意见', exact: true })).toBeVisible();
      const requests: Record<string, unknown>[] = [];
      await page.route(`**/api/projects/${fixture.id}/runs`, async (route) => {
        requests.push(route.request().postDataJSON());
        await route.fulfill({ status: 202, json: { id: 'review-fixture' } });
      });
      await page.getByRole('textbox', { name: '专家反馈', exact: true }).fill('');
      await page.getByRole('button', { name: '确认当前产物', exact: true }).click();
      await expect.poll(() => requests.length).toBe(1);
      expect(requests[0]).toMatchObject({ action: 'review', answer: '' });
      expect(requests[0].checkpoint_token).toBeTruthy();
    } else {
      await expect(page.getByRole('button', { name: '确认当前产物', exact: true })).toHaveCount(0);
      await expect(page.getByRole('textbox', { name: '研究指令', exact: true })).toBeVisible();
    }
  });
}
