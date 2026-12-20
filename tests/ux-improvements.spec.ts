import { expect, test } from '@playwright/test';
import type { Project } from '../src/api/client';
import { sortProjects } from '../src/features/projects/projectOrder';
import { taskStatus } from '../src/features/workbench/taskStatus';

function project(id: string, status: string, time: string): Project {
  return {
    id,
    status,
    name: id,
    path: '/fixture',
    created_at: time,
    checkpoint_token: '',
    state: { status, history: [], current_node: 'literature' },
    progress: {},
    runs: [],
  };
}
test('attention sorting is stable, prioritizes decisions, and recent sorting uses completion time', () => {
  const finished = project('finished', 'completed', '2026-12-01T00:00:00Z');
  finished.runs = [
    {
      id: 'r',
      status: 'completed',
      created_at: '2026-12-02T00:00:00Z',
      finished_at: '2026-12-13T00:00:00Z',
      options: {},
    },
  ];
  const running = project('running', 'running', '2026-12-12T00:00:00Z');
  const waiting = project('waiting', 'awaiting_answer', '2026-12-03T00:00:00Z');
  const input = [finished, running, waiting];
  expect(sortProjects(input, 'attention').map((p) => p.id)).toEqual([
    'waiting',
    'running',
    'finished',
  ]);
  expect(sortProjects(input, 'updated').map((p) => p.id)).toEqual([
    'finished',
    'running',
    'waiting',
  ]);
  expect(input[0]).toBe(finished);
});
test('completed followup is labeled as a task outcome without claiming all research stages finished', () => {
  expect(taskStatus(project('p', 'completed', ''))).toBe('本次任务已完成');
  expect(taskStatus(project('p', 'awaiting_answer', ''))).toBe('需要你回答问题');
  expect(taskStatus(project('p', 'partial', ''))).toContain('部分完成');
});
test('project page defaults to attention ordering, includes awaiting-answer projects in review filter', async ({
  page,
}) => {
  await page.route('**/api/projects', (route) =>
    route.fulfill({
      json: [
        project('finished-first', 'completed', '2026-12-13T00:00:00Z'),
        project('needs-answer', 'awaiting_answer', '2026-12-03T00:00:00Z'),
      ],
    }),
  );
  await page.goto('/projects');
  await expect(page.locator('a.project-card').first()).toContainText('needs-answer');
  await page.locator('.ant-select[aria-label="项目排序"]').click();
  await page.getByText('最近更新', { exact: true }).click();
  await expect(page.locator('a.project-card').first()).toContainText('finished-first');
  await page.getByText('待审阅', { exact: true }).click();
  await expect(page.locator('a.project-card')).toHaveCount(1);
  await expect(page.locator('a.project-card')).toContainText('needs-answer');
});
test('gallery shows the updated time of a generated image', async ({
  page,
}) => {
  const projects = await (await page.request.get('/api/projects')).json();
  const fixture = projects.find((p: { name: string }) => p.name === 'battery-study');
  await page.route(`**/api/projects/${fixture.id}/files`, (route) =>
    route.fulfill({
      json: {
        files: [
          { path: 'figures/Fig2_dataset.png', size: 100, modified: 1797000000, paper_figure: true },
        ],
        truncated: false,
      },
    }),
  );
  await page.route(`**/api/projects/${fixture.id}/download?*`, (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYioAAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  );
  await page.goto(`/projects/${fixture.id}`);
  await page.getByRole('tab', { name: '图片', exact: true }).click();
  await expect(page.locator('.figure-version')).toContainText('更新于');
});
