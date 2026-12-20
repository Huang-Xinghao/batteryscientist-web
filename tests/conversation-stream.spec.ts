import { expect, test, type Page } from '@playwright/test';

const RUN = 'stream-run';

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'wait' });
});

type Step = [kind: string, data: Record<string, unknown>];

/** A running project whose activity history is exactly `steps`. */
async function openWithActivity(
  page: Page,
  steps: Step[],
  running: boolean | (() => boolean) = true,
) {
  await page.route(/\/api\/projects\/[^/?]+$/, async (route) => {
    const response = await route.fetch();
    const project = await response.json();
    const live = typeof running === 'function' ? running() : running;
    await route.fulfill({
      response,
      json: {
        ...project,
        status: live ? 'running' : 'completed',
        state: { ...project.state, status: 'running', current_node: 'literature' },
        runs: [
          {
            id: RUN,
            status: live ? 'running' : 'completed',
            created_at: new Date(Date.now() - 60_000).toISOString(),
            options: { action: 'coordinate', message_prompt: '调研跨电芯泛化' },
          },
        ],
      },
    });
  });
  await page.route('**/api/projects/*/activity?*', (route) => {
    const url = new URL(route.request().url());
    const projectId = url.pathname.split('/')[3];
    const base = Date.now() - 50_000;
    return route.fulfill({
      json: {
        has_more: false,
        events: steps
          .map(([kind, data], index) => ({
            id: 500 + index,
            project_id: projectId,
            run_id: RUN,
            kind,
            data: { role: 'idea_generator', phase: 'literature', iteration: 1, ...data },
            created_at: new Date(base + index * 4_000).toISOString(),
          }))
          .filter((event) => event.id > Number(url.searchParams.get('after') || 0)),
      },
    });
  });
  await page.route('**/api/projects/*/events?*', (route) => route.abort());
  await page.goto('/projects');
  await page
    .getByRole('link')
    .filter({ has: page.getByRole('heading', { name: 'battery-study' }) })
    .click();
}

test('stream gap is filled from history without duplicating the later reply', async ({ page }) => {
  await page.addInitScript(() => {
    class StreamMock {
      onopen?: () => void;
      onmessage?: (event: MessageEvent) => void;
      onerror?: () => void;
      constructor(url: string) {
        const project = new URL(url, location.href).pathname.split('/')[3];
        window.addEventListener('simulate-gap', () => {
          this.onmessage?.(new MessageEvent('message', { data: JSON.stringify({
            id: 502, project_id: project, kind: 'assistant_output', run_id: 'stream-run',
            created_at: new Date().toISOString(),
            data: { role: 'idea_generator', phase: 'literature', iteration: 1, content: '后到的结论' },
          }) }));
          this.onerror?.();
        });
        setTimeout(() => this.onopen?.(), 0);
      }
      close() {}
    }
    Object.defineProperty(window, 'EventSource', { value: StreamMock });
  });
  const history: Step[] = [['assistant_output', { content: '最早的结论' }]];
  await openWithActivity(page, history);
  await expect(page.getByText('最早的结论', { exact: true }).first()).toBeVisible();
  history.push(['assistant_output', { content: '补回的结论' }], ['assistant_output', { content: '后到的结论' }]);
  await page.evaluate(() => window.dispatchEvent(new Event('simulate-gap')));
  await expect(page.getByText('补回的结论', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('后到的结论', { exact: true })).toHaveCount(1);
});

const tools: Step[] = [
  ['tool_start', { tool: 'search_wiki', call_id: 'a', arguments: '{"query":"cross-cell"}' }],
  ['tool_end', { tool: 'search_wiki', call_id: 'a', output: '找到 12 条' }],
  ['tool_start', { tool: 'read_wiki', call_id: 'b', arguments: '{"path":"papers/a.md"}' }],
  ['tool_end', { tool: 'read_wiki', call_id: 'b', output: '论文摘要' }],
];

test('user history remains visible during a worker handoff and after reload', async ({ page }) => {
  await page.route('**/api/projects/*/messages*', (route) =>
    route.fulfill({
      json: {
        messages: Array.from({ length: 35 }, (_, index) => ({
          id: `saved-message-${index}`,
          created_at: new Date(Date.now() - (40 - index) * 60000).toISOString(),
          content: `已保存的用户消息 ${index}`,
          label: '研究指令',
        })),
        next_cursor: null,
      },
    }),
  );
  await openWithActivity(page, [
    ['assignment_start', { assignment: { role: 'idea_generator', node: 'literature' } }],
    ['model_start', {}],
  ]);
  await expect(page.locator('.user-message')).toHaveCount(36);
  await expect(page.locator('.user-message').filter({ hasText: '已保存的用户消息 0' })).toHaveCount(
    1,
  );
  await page.reload();
  await expect(page.locator('.user-message')).toHaveCount(36);
  await expect(
    page.locator('.user-message').filter({ hasText: '已保存的用户消息 34' }),
  ).toHaveCount(1);
});

for (const width of [1512, 390]) {
  test(`scrolling up loads earlier messages and execution records at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let olderRequests = 0;
    let olderActivityRequests = 0;
    let release: () => void = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/projects/*/messages*', async (route) => {
      const older = new URL(route.request().url()).searchParams.has('before');
      if (older) {
        olderRequests += 1;
        await hold;
      }
      const start = older ? 0 : 20;
      await route.fulfill({
        json: {
          messages: Array.from({ length: 20 }, (_, index) => ({
            id: `scroll-message-${start + index}`,
            created_at: new Date(Date.now() - (60 - start - index) * 60000).toISOString(),
            content: `历史研究指令 ${start + index}`,
            label: '研究指令',
          })),
          next_cursor: older ? null : 'older-messages',
        },
      });
    });
    await openWithActivity(page, [], false);
    await page.route('**/api/projects/*/activity?*', async (route) => {
      const url = new URL(route.request().url());
      const older = url.searchParams.has('before');
      if (older) {
        olderActivityRequests += 1;
        await hold;
      }
      const start = older ? 0 : 20;
      await route.fulfill({
        json: {
          has_more: !older,
          events: url.searchParams.has('after')
            ? []
            : Array.from({ length: 20 }, (_, index) => ({
                id: start + index + 1,
                project_id: url.pathname.split('/')[3],
                run_id: RUN,
                kind: 'assistant_output',
                data: { role: 'main', content: `历史执行记录 ${start + index}` },
                created_at: new Date(
                  Date.now() - (60 - start - index) * 60000 + 1000,
                ).toISOString(),
              })),
        },
      });
    });
    await page.reload();
    await expect(page.locator('.user-message')).toHaveCount(21);
    await expect(page.getByRole('button', { name: '加载更早的执行记录' })).toHaveCount(0);
    const scroller = page.locator('.conversation-scroll');
    await scroller.evaluate((element) => {
      element.scrollTop = 100;
    });
    await expect.poll(() => olderRequests).toBe(1);
    const anchor = page.locator('.user-message').filter({ hasText: '历史研究指令 21' });
    await expect.poll(() => olderActivityRequests).toBe(1);
    const before = (await anchor.boundingBox())!.y;
    await scroller.hover();
    await page.mouse.wheel(0, -1);
    release();
    await expect(page.locator('.user-message')).toHaveCount(41);
    await expect(page.getByText('历史执行记录 0', { exact: true })).toHaveCount(1);
    await expect
      .poll(async () => Math.abs((await anchor.boundingBox())!.y - before))
      .toBeLessThan(5);
    expect(olderRequests).toBe(1);
    expect(olderActivityRequests).toBe(1);
    await scroller.evaluate((element) => {
      element.scrollTop = 0;
    });
    await expect(page.locator('.user-message').filter({ hasText: '历史研究指令 0' })).toBeVisible();
    expect(olderRequests).toBe(1);
  });
}

test('finished tool calls fold into one steps block that opens step by step', async ({ page }) => {
  await openWithActivity(
    page,
    [['model_start', {}], ...tools, ['assistant_output', { content: '调研完成。' }]],
    false,
  );
  const process = page.getByRole('region', { name: '执行过程' });
  await expect(process).toHaveCount(1);
  await expect(process).toContainText('已完成 2 步');
  await expect(process).toContainText('检索范式库');
  await expect(page.getByText('论文摘要')).toBeHidden();
  await process.getByRole('button', { name: /已完成 2 步/ }).click();
  await expect(process.locator('.process-step-duration')).toHaveText(['4 秒', '4 秒']);
  await process.getByRole('button', { name: /^阅读范式库条目/ }).click();
  await expect(page.getByText('论文摘要')).toBeVisible();
  await expect(page.getByText('调研完成。')).toBeVisible();
});

test('a running step keeps the block open and names the current step', async ({ page }) => {
  await openWithActivity(page, [
    ['model_start', {}],
    ...tools,
    ['tool_start', { tool: 'search_literature', call_id: 'c', arguments: '{"query":"transfer"}' }],
  ]);
  const process = page.getByRole('region', { name: '执行过程' });
  await expect(process.getByRole('button', { name: /正在检索文献/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(process).toContainText('第 3 步');
});

test('model thinking streams open and folds to its duration when done', async ({ page }) => {
  await openWithActivity(page, [
    ['model_start', {}],
    ['assistant_reasoning_delta', { content: '先确认数据划分方式，' }],
  ]);
  const live = page.getByRole('region', { name: '思考过程' });
  await expect(live.getByRole('button', { name: /思考中/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(live).toContainText('先确认数据划分方式');
  // Thinking is visible, so the generic indicator stays away.
  await expect(page.getByRole('status').filter({ hasText: '正在思考' })).toHaveCount(0);

  await page.unrouteAll({ behavior: 'wait' });
  await openWithActivity(
    page,
    [
      ['model_start', {}],
      ['assistant_reasoning', { content: '先确认数据划分方式，再比较方法。' }],
      ['assistant_output', { content: '结论如下。' }],
    ],
    false,
  );
  const done = page.getByRole('region', { name: '思考过程' });
  const summary = done.getByRole('button', { name: /已思考 \d+ 秒/ });
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await summary.click();
  await expect(done).toContainText('再比较方法');
});

test('an agent working without streamed text shows that it is thinking', async ({ page }) => {
  await openWithActivity(page, [['model_start', { role: 'main', phase: 'coordinator' }]]);
  await expect(page.getByRole('status').filter({ hasText: '正在思考' })).toBeVisible();
});

for (const width of [1512, 390]) {
  test(`progress notes and tools fold together after completion at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let running = true;
    const steps: Step[] = [
      ['assistant_output', { content: '先核对当前数据来源。', output_kind: 'progress' }],
      ...tools,
      [
        'assistant_output',
        { content: '已确认数据来源，正在整理主要发现。', output_kind: 'progress', iteration: 2 },
      ],
    ];
    await openWithActivity(page, steps, () => running);
    const journey = page.getByRole('region', { name: '任务过程' });
    const toggle = journey.locator('.journey-summary');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(
      journey.getByText('已确认数据来源，正在整理主要发现。', { exact: true }),
    ).toBeVisible();
    running = false;
    steps.push([
      'assistant_output',
      { content: '最终结论：已完成文献整理。', output_kind: 'final', iteration: 3 },
    ]);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false', { timeout: 20000 });
    await expect(page.getByText('最终结论：已完成文献整理。', { exact: true })).toBeVisible();
    await expect(journey.getByText('先核对当前数据来源。', { exact: true })).toBeHidden();
    await toggle.click();
    await expect(journey.getByText('先核对当前数据来源。', { exact: true })).toBeVisible();
    await journey.getByRole('button', { name: /已完成 2 步/ }).click();
    await journey.getByRole('button', { name: /^阅读范式库条目/ }).click();
    await expect(journey.getByText('论文摘要', { exact: true })).toBeVisible();
    await page.reload();
    const restored = page.getByRole('region', { name: '任务过程' });
    await expect(restored.locator('.journey-summary')).toHaveAttribute('aria-expanded', 'false');
    await restored.locator('.journey-summary').click();
    await expect(
      restored.getByText('已确认数据来源，正在整理主要发现。', { exact: true }),
    ).toBeVisible();
  });
}
