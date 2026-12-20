import { useEffect, useRef, useState, useEffectEvent } from 'react';
import { App, Button, Checkbox, Input, Modal } from 'antd';
import { useMutation } from '@tanstack/react-query';
import { request } from '../../api/client';
import './paper-tools.css';

export type PaperEditor = import('monaco-editor').editor.IStandaloneCodeEditor;
export type PaperPreview = { token: string; source: string };
type Point = { page: number; x: number; y: number };
type Issue = { error: string; path?: string; line?: number };
type Change = { before: string; after: string };

export function PaperTools({
  projectId,
  path,
  draft,
  editor,
  preview,
  click,
  onPoint,
  onPreview,
  onPane,
  onLocate,
}: {
  projectId: string;
  path: string;
  draft: string;
  editor?: PaperEditor;
  preview?: PaperPreview;
  click?: Point;
  onPoint: (point: Point) => void;
  onPreview: (preview: PaperPreview) => void;
  onPane: (pane: string) => void;
  onLocate?: (path: string, line: number) => void;
}) {
  const { message } = App.useApp();
  const base = `/projects/${projectId}/paper`;
  const [auto, setAuto] = useState(false);
  const [issue, setIssue] = useState<Issue>();
  const [selection, setSelection] = useState<{ text: string; start: number; source: string }>();
  const [instruction, setInstruction] = useState('润色选中段落，保持原意、数值和 LaTeX 命令不变。');
  const [accepted, setAccepted] = useState<number[]>([]);
  const attempted = useRef<string | undefined>(undefined);
  function locate(file: string, line: number) {
    if (file !== path) return onLocate?.(file, line);
    onPane('source');
    requestAnimationFrame(() => {
      editor?.setPosition({ lineNumber: line, column: 1 });
      editor?.revealLineInCenter(line);
      editor?.focus();
    });
  }
  const compile = useMutation({
    mutationFn: (content: string) =>
      request<{ token: string } | Issue>(`${base}/preview`, {
        method: 'POST',
        body: JSON.stringify({ path, content }),
      }),
    onMutate: (content) => {
      attempted.current = content;
      setIssue(undefined);
    },
    onSuccess: (result, source) => {
      if ('error' in result) {
        setIssue(result);
        return;
      }
      onPreview({ token: result.token, source });
      if (!auto) onPane('pdf');
    },
    onError: (error) => {
      setIssue({ error: error.message });
      setAuto(false);
    },
  });
  const runAuto = useEffectEvent(() => compile.mutate(draft));
  useEffect(() => {
    if (!auto || compile.isPending || !draft || attempted.current === draft) return;
    const timer = setTimeout(runAuto, 1600);
    return () => clearTimeout(timer);
  }, [draft, auto, compile.isPending]);
  const synced = preview && preview.source === draft;
  const syncUrl = `${base}/preview/${preview?.token}/sync`;
  async function forward() {
    const line = editor?.getPosition()?.lineNumber;
    if (!line || !synced) return;
    try {
      const point = await request<Point>(
        `${syncUrl}?path=${encodeURIComponent(path)}&line=${line}`,
      );
      onPane('pdf');
      onPoint(point);
    } catch (error) {
      message.warning((error as Error).message);
    }
  }
  const reverse = useEffectEvent((file: string, line: number) => locate(file, line));
  const warn = useEffectEvent((error: Error) => message.warning(error.message));
  useEffect(() => {
    if (!click || !synced) return;
    const controller = new AbortController();
    request<{ path: string; line: number }>(
      `${syncUrl}?page=${click.page}&x=${click.x}&y=${click.y}`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (!controller.signal.aborted) reverse(result.path, result.line);
      })
      .catch((error) => {
        if (!controller.signal.aborted) warn(error);
      });
    return () => controller.abort();
  }, [click, syncUrl, synced]);
  const revise = useMutation({
    mutationFn: () =>
      request<Change[]>(`${base}/revise`, {
        method: 'POST',
        body: JSON.stringify({ text: selection?.text, instruction }),
      }),
    onMutate: () => setAccepted([]),
    onError: (error) => message.error(error.message),
  });
  function suggest() {
    const model = editor?.getModel();
    const range = editor?.getSelection();
    if (!model || !range) return;
    const text = model.getValueInRange(range);
    if (!text.trim() || text.length > 12000) return message.info('请在源码中选中 1 至 12000 字符');
    revise.reset();
    setAccepted([]);
    setInstruction('润色选中段落，保持原意、数值和 LaTeX 命令不变。');
    setSelection({
      text,
      start: model.getOffsetAt(range.getStartPosition()),
      source: model.getValue(),
    });
  }
  function apply() {
    const model = editor?.getModel();
    if (!model || !editor || !selection || model.getValue() !== selection.source)
      return message.warning('源码已变化，请重新选择');
    const edits = (revise.data ?? []).flatMap(({ before, after }, index) => {
      if (!accepted.includes(index)) return [];
      const start = selection.start + selection.text.indexOf(before);
      const from = model.getPositionAt(start),
        to = model.getPositionAt(start + before.length);
      return [
        {
          range: {
            startLineNumber: from.lineNumber,
            startColumn: from.column,
            endLineNumber: to.lineNumber,
            endColumn: to.column,
          },
          text: after,
        },
      ];
    });
    editor.pushUndoStop();
    editor.executeEdits('paper-revision', edits);
    editor.pushUndoStop();
    setSelection(undefined);
    onPane('source');
  }
  return (
    <>
      <div className="paper-tools">
        <Button
          size="small"
          loading={compile.isPending}
          disabled={!draft}
          onClick={() => compile.mutate(draft)}
        >
          编译预览
        </Button>
        <Checkbox
          checked={auto}
          onChange={(event) => {
            attempted.current = undefined;
            setAuto(event.target.checked);
          }}
        >
          自动编译
        </Checkbox>
        <Button
          size="small"
          type="text"
          disabled={!synced || !editor}
          onClick={forward}
          title="先编译预览，再定位光标所在行"
        >
          定位 PDF
        </Button>
        <Button size="small" type="text" disabled={!editor} onClick={suggest}>
          AI 修改选区
        </Button>
      </div>
      {issue && (
        <div className="paper-issue" role="alert">
          {issue.path && issue.line && (
            <Button size="small" onClick={() => locate(issue.path!, issue.line!)}>
              {issue.path}:{issue.line}
            </Button>
          )}
          {issue.error}
          {issue.path === path && issue.line && (
            <Button
              size="small"
              onClick={() => {
                const model = editor?.getModel();
                if (!model || !issue.line || issue.line > model.getLineCount()) return;
                const first = Math.max(1, issue.line - 2),
                  last = Math.min(model.getLineCount(), issue.line + 2);
                setSelection({
                  source: model.getValue(),
                  start: model.getOffsetAt({ lineNumber: first, column: 1 }),
                  text: model
                    .getLinesContent()
                    .slice(first - 1, last)
                    .join(model.getEOL()),
                });
                setInstruction(`修复第 ${issue.line} 行附近的编译错误：${issue.error}`);
                revise.reset();
                setAccepted([]);
              }}
            >
              AI 建议修复
            </Button>
          )}
          <Button type="text" size="small" onClick={() => setIssue(undefined)}>
            关闭
          </Button>
        </div>
      )}
      <Modal
        open={!!selection}
        title="AI 修改建议"
        onCancel={() => setSelection(undefined)}
        footer={null}
      >
        <p>只将以下选区和要求发送给已配置的论文模型。勾选的改动只写入草稿，可撤销。</p>
        <pre className="paper-selection">{selection?.text}</pre>
        <Input.TextArea
          aria-label="修改要求"
          value={instruction}
          maxLength={1500}
          onChange={(event) => setInstruction(event.target.value)}
        />
        <Button
          disabled={!instruction.trim()}
          loading={revise.isPending}
          onClick={() => revise.mutate()}
        >
          生成建议
        </Button>
        {revise.data?.length === 0 && <p>没有建议修改的内容。</p>}
        {revise.data?.map(({ before, after }, index) => (
          <div className="paper-change" key={index}>
            <Checkbox
              checked={accepted.includes(index)}
              onChange={(event) =>
                setAccepted(
                  event.target.checked
                    ? [...accepted, index]
                    : accepted.filter((item) => item !== index),
                )
              }
            >
              采用修改 {index + 1}
            </Checkbox>
            <del>{before}</del>
            <ins>{after || '（删除）'}</ins>
          </div>
        ))}
        {!!revise.data?.length && (
          <Button type="primary" disabled={!accepted.length} onClick={apply}>
            应用所选修改
          </Button>
        )}
      </Modal>
    </>
  );
}
