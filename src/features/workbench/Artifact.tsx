import { Suspense, lazy, useEffect, useState, type CSSProperties } from 'react';
import { useBlocker } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Empty, Image, Segmented, Select, Skeleton, Spin } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { api, ApiError, type ProjectFile } from '../../api/client';
import type { ResearchContext } from './literature/trace';
import LiteratureJourney from './literature/LiteratureJourney';
import './artifact.css';
import Editor from './SafeEditor';
import { PaperTools, type PaperPreview, type PaperEditor } from './PaperTools';
import { PaneDivider } from '../../shared/file-preview/PaneDivider';
import { isImagePath } from '../../shared/file-preview/display';
import { siblingImages } from '../../shared/file-preview/siblingImages';
import { ProjectFileLink } from '../../shared/file-preview/ProjectFileLink';
import { ProjectImage } from '../../shared/file-preview/ProjectImage';
const ModelProposal = lazy(() => import('./ModelProposal'));
const PdfReader = lazy(() => import('./PdfReader'));

export function Artifact(
  props: Parameters<typeof FileArtifact>[0] & {
    modelArchitecture?: boolean;
    reviewRequest?: number;
    workflowStage?: string;
    collaborationMode?: 'auto' | 'expert';
  },
) {
  if (!props.modelArchitecture || props.path !== 'refine-logs/FINAL_PROPOSAL.md')
    return <FileArtifact {...props} />;
  return (
    <Suspense fallback={<Spin className="editor-loading" />}>
      <ModelProposal projectId={props.projectId} />
    </Suspense>
  );
}

function FileArtifact({
  projectId,
  path,
  running,
  onDirtyChange,
  files,
  initialMode,
  live = false,
  research,
  onOpen,
  sourceLine,
  onLocate,
  literatureGraph = false,
}: {
  projectId: string;
  path: string;
  running: boolean;
  files: ProjectFile[];
  onDirtyChange: (dirty: boolean) => void;
  initialMode?: '预览' | '编辑';
  /** The event stream is connected and refreshes this file when it changes. */
  live?: boolean;
  research?: ResearchContext;
  literatureGraph?: boolean;
  onOpen?: (path: string) => void;
  sourceLine?: number;
  onLocate?: (path: string, line: number) => void;
}) {
  const { message, modal } = App.useApp();
  const client = useQueryClient();
  const isMarkdown = /\.md$/i.test(path);
  const isLiterature = path === 'literature/RESEARCH_REPORT.md';
  const isTex = /\.(tex|bib)$/i.test(path);
  const inlineEdit = isMarkdown || isTex;
  const images = siblingImages(path, files);
  const [imagePreview, setImagePreview] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  // Reports open for reading first; LaTeX sources open straight into the editor.
  const [mode, setMode] = useState<string>(initialMode || (isTex ? '编辑' : '预览'));
  const [baseContent, setBaseContent] = useState('');
  const [saveError, setSaveError] = useState('');
  const [draft, setDraft] = useState('');
  const [baseHash, setBaseHash] = useState('');
  const dirty = mode === '编辑' && draft !== baseContent;
  const file = useQuery({
    queryKey: ['file', projectId, path],
    queryFn: async () => {
      try {
        return await api.file(projectId, path);
      } catch (error) {
        // Literature discovery starts before the report is written. A missing
        // report is expected here; keep real access/network failures visible.
        if (isLiterature && error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    enabled: !!path,
    refetchInterval:
      running && (mode !== '编辑' || (inlineEdit && !dirty)) ? (live ? 15000 : 6000) : false,
    refetchOnWindowFocus: mode !== '编辑' || (inlineEdit && !dirty),
  });
  const [pdfPath, setPdfPath] = useState('');
  const [latexPane, setLatexPane] = useState('source');
  const [editor, setEditor] = useState<PaperEditor>();
  const [preview, setPreview] = useState<PaperPreview>();
  const [point, setPoint] = useState<{page:number; x:number; y:number}>();
  const [click, setClick] = useState<{page:number; x:number; y:number}>();
  const [savedSource, setSavedSource] = useState(false);
  const [sourceWidth, setSourceWidth] = useState(50);
  const pdfs = files.filter((file) => /\.pdf$/i.test(file.path));
  const pairedPdf =
    pdfs.find((file) => file.path === path.replace(/\.tex$/i, '.pdf'))?.path ||
    pdfs.find((file) => file.path === 'paper/main.pdf')?.path ||
    pdfs.find((file) => file.path.startsWith(path.slice(0, path.lastIndexOf('/') + 1)))?.path;
  const selectedPdf = pdfPath || pairedPdf || '';
  const pdf = files.find((file) => file.path === selectedPdf);
  const source = files.find((file) => file.path === path);
  const stalePdf = savedSource || (pdf && source && source.modified > pdf.modified);
  const mainSource =
    files.find((file) => file.path === path.replace(/\.pdf$/i, '.tex'))?.path ||
    files.find((file) => file.path === 'paper/main.tex')?.path;

  useEffect(() => {
    setMode(initialMode || (isTex ? '编辑' : '预览'));
    setPdfPath('');
    setSavedSource(false);
    setDraft('');
    setBaseHash('');
    setBaseContent('');
    setSaveError('');
  }, [path, projectId, isTex, initialMode]);
  useEffect(() => {
    if (!inlineEdit || !file.data?.editable || dirty) return;
    setDraft(file.data.content || '');
    setBaseContent(file.data.content || '');
    setBaseHash(file.data.sha256 || '');
  }, [inlineEdit, file.data, dirty, mode]);
  const save = useMutation({
    mutationFn: (snapshot: string) => {
      if (running) throw new Error('任务仍在运行，请等待阶段审阅或停止运行后保存。');
      return api.save(projectId, path, snapshot, baseHash);
    },
    onSuccess: (data, snapshot) => {
      client.setQueryData(['file', projectId, path], data);
      client.invalidateQueries({ queryKey: ['project', projectId] });
      setBaseHash(data.sha256 || '');
      setBaseContent(snapshot);
      setSaveError('');
      message.success('文件已保存');
      if (isTex) setSavedSource(true);
      // New typing made while this snapshot saves stays in the editor.
      client.invalidateQueries({ queryKey: ['files', projectId] });
    },
    onError: (error: Error) => {
      setSaveError(
        error instanceof ApiError && error.status === 409
          ? `${error.message}。草稿已保留；可先下载草稿，再重新加载最新文件进行核对。`
          : error.message,
      );
      message.error(error.message);
    },
  });
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const dialog = modal.confirm({
      title: '放弃未保存的修改并离开？',
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    });
    return () => dialog.destroy();
  }, [blocker, modal]);
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
  if (!path)
    return (
      <div className="artifact-empty">
        <span className="empty-document">
          <FileTextOutlined />
        </span>
        <h3>研究产物将在这里呈现</h3>
        <p>选择阶段报告或项目文件，查看研究的每一步。</p>
      </div>
    );
  return (
    <div className={`artifact-panel ${isTex ? 'latex-artifact' : ''}`}>
      {saveError && (
        <Alert
          className="artifact-edit-notice"
          type="error"
          banner
          message={saveError}
          action={
            <Button
              size="small"
              onClick={() =>
                modal.confirm({
                  title: '重新加载文件并放弃当前草稿？',
                  content: '当前未保存的修改将被丢弃。',
                  onOk: async () => {
                    const result = await file.refetch();
                    if (!result.data || result.isError) throw new Error('重新加载失败，草稿已保留');
                    setDraft(result.data.content || '');
                    setBaseContent(result.data.content || '');
                    setBaseHash(result.data.sha256 || '');
                    setSaveError('');
                  },
                })
              }
            >
              重新加载文件
            </Button>
          }
        />
      )}
      {dirty && !isTex && (
        <Alert type="warning" banner message="有未保存的修改，请在切换文件或页面前保存。" />
      )}
      <div
        className={`artifact-content ${isTex ? 'is-latex' : ''}`}
        tabIndex={0}
        role="region"
        aria-label="文件内容"
      >
        {isLiterature && literatureGraph ? (
          <LiteratureJourney
            running={running}
            content={file.data?.content || ''}
            research={research}
            reportLoading={file.isPending}
            reportWaiting={file.isSuccess && !file.data}
            reportError={file.isError ? (file.error as Error).message : ''}
            retryReport={() => void file.refetch()}
          />
        ) : file.isPending ? (
          <div className="artifact-padding">
            <Skeleton active paragraph={{ rows: 10 }} />
          </div>
        ) : file.isError ? (
          <Alert
            type="error"
            showIcon
            message="文件加载失败"
            description={(file.error as Error).message}
            action={<Button onClick={() => file.refetch()}>重试</Button>}
          />
        ) : isLiterature && !file.data ? (
          <Empty description="研究报告尚未生成，可在文献图谱查看检索进展" />
        ) : isTex ? (
          <>
            {path.startsWith('paper/') && file.data?.editable && (
              <PaperTools projectId={projectId} path={path} draft={draft} editor={editor}
                preview={preview} click={click} onLocate={onLocate} onPane={setLatexPane}
                onPreview={next => { setClick(undefined); setPoint(undefined); setPreview(next); }} onPoint={setPoint} />
            )}
            <Segmented
              className="latex-mobile-switch"
              aria-label="论文面板"
              value={latexPane}
              onChange={setLatexPane}
              options={[
                { label: 'LaTeX 源码', value: 'source' },
                { label: 'PDF 预览', value: 'pdf' },
              ]}
            />
            <div
              className={`latex-workspace show-${latexPane}`}
              style={{ '--source-width': `${sourceWidth}%` } as CSSProperties}
            >
              <section className="latex-source">
                {file.data?.editable ? (
                  <Suspense fallback={<Spin className="editor-loading" />}>
                    <div className="editor-host">
                      <Editor
                        onReady={instance => {
                          setEditor(instance);
                          if (sourceLine) {
                            instance.setPosition({lineNumber:sourceLine,column:1});
                            instance.revealLineInCenter(sourceLine);
                          }
                        }}
                        value={draft}
                        path={path}
                        onChange={setDraft}
                        dirty={dirty}
                        saving={save.isPending}
                        onSave={() => {
                          if (!running && dirty && !save.isPending) save.mutate(draft);
                        }}
                      />
                    </div>
                  </Suspense>
                ) : (
                  <pre className="source-preview" tabIndex={0}>
                    {file.data?.content || ''}
                  </pre>
                )}
              </section>
              <PaneDivider value={sourceWidth} onChange={setSourceWidth} />
              <section className="latex-pdf">
                {selectedPdf || preview ? (
                  <Suspense fallback={<Spin className="editor-loading" />}>
                    <PdfReader
                      projectId={projectId}
                      path={selectedPdf}
                      previewUrl={preview && `/api/projects/${projectId}/paper/preview/${preview.token}`}
                      point={point}
                      onLocate={preview && preview.source === draft ? setClick : undefined}
                      modified={pdf?.modified}
                      heading={
                        <>
                          {preview ? <span>{preview.source === draft ? '草稿预览 · 双击定位源码' : '预览已过期'}</span> : (dirty || stalePdf) && (
                            <span
                              className="pdf-stale-indicator"
                              title="源码已修改，PDF 待重新编译"
                            >
                              待编译
                            </span>
                          )}
                          {preview ? <Button type="text" size="small" onClick={() => setPreview(undefined)}>退出预览</Button> : <Select
                            aria-label="选择论文 PDF"
                            size="small"
                            value={selectedPdf}
                            onChange={setPdfPath}
                            options={pdfs.map((file) => ({ value: file.path, label: file.path }))}
                          />}
                        </>
                      }
                    />
                  </Suspense>
                ) : (
                  <Empty description="尚无已编译 PDF，完成编译交付后可在这里对照查看" />
                )}
              </section>
            </div>
          </>
        ) : mode === '编辑' ? (
          <Suspense fallback={<Spin className="editor-loading" />}>
            <div className="editor-host">
              <Editor
                value={draft}
                path={path}
                onChange={setDraft}
                dirty={dirty}
                saving={save.isPending}
                onSave={() => {
                  if (!running && dirty && !save.isPending) save.mutate(draft);
                }}
              />
            </div>
          </Suspense>
        ) : file.data?.kind === 'binary' ? (
          path.endsWith('.pdf') ? (
            <Suspense fallback={<Spin className="editor-loading" />}>
              <PdfReader
                projectId={projectId}
                path={path}
                modified={source?.modified}
                onSource={mainSource && onOpen ? () => onOpen(mainSource) : undefined}
              />
            </Suspense>
          ) : isImagePath(path) ? (
            <div className="image-preview">
              <Image.PreviewGroup
                items={images.map((image) => ({
                  src: `${api.download(projectId, image.path)}&v=${image.modified}`,
                  alt: image.path,
                }))}
                preview={{
                  visible: imagePreview,
                  current: imageIndex,
                  onVisibleChange: setImagePreview,
                  onChange: setImageIndex,
                }}
              >
                <Image
                  alt={path}
                  src={`${api.download(projectId, path)}&v=${source?.modified}`}
                  onClick={() => {
                    setImageIndex(
                      Math.max(
                        0,
                        images.findIndex((image) => image.path === path),
                      ),
                    );
                    setImagePreview(true);
                  }}
                />
              </Image.PreviewGroup>
              <p className="muted">点击放大，可切换查看同目录图片、缩放和旋转</p>
            </div>
          ) : (
            <Empty description="此文件可下载后查看" />
          )
        ) : path.endsWith('.md') ? (
          <article className="markdown markdown-reading">
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeKatex]}
              components={{
                a: ({ href, title, children }) => (
                  <ProjectFileLink
                    projectId={projectId}
                    report={path}
                    href={href}
                    title={title}
                    onOpen={onOpen}
                  >
                    {children}
                  </ProjectFileLink>
                ),
                img: ({ alt, src, title }) => (
                  <ProjectImage
                    projectId={projectId}
                    report={path}
                    files={files}
                    src={src}
                    alt={alt}
                    title={title}
                  />
                ),
              }}
            >
              {file.data?.content || ''}
            </ReactMarkdown>
          </article>
        ) : (
          <pre className="source-preview" tabIndex={0}>
            {file.data?.content || ''}
          </pre>
        )}
      </div>
    </div>
  );
}
