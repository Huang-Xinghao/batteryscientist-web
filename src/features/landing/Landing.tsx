import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  ArrowRightOutlined,
  ArrowDownOutlined,
  DownloadOutlined,
  MenuOutlined,
  CloseOutlined,
  CheckOutlined,
  BookOutlined,
  ExperimentOutlined,
  AuditOutlined,
  ApartmentOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { BrandSymbol } from '../../components/BrandSymbol';
import { useChargeNavigate } from '../../components/fx/chargeContext';
import { artifactStages } from '../workbench/artifactStages';
import { CycleLab } from './CycleLab';
import { ResearchDiagram } from './ResearchDiagram';
import { ResearchLoop } from './ResearchLoop';
import { ResearchStory } from './ResearchStory';
import { showcasePapers } from './papers';
import './landing.css';

const stageNotes: Record<string, string> = {
  literature: '检索论文，归纳研究 Gap',
  data_search: '定位可用的电池数据集',
  ideas: '提出候选研究方案',
  refine: '评审并收敛正式方案',
  experiment_plan: '拆解实验与评估指标',
  experiment_bridge: '编写代码并运行实验',
  paper_plan: '组织论文结构与论证',
  paper_figure: '生成论文图表',
  paper_write: '写成 LaTeX 稿件',
  paper_compile: '编译 PDF 交付',
  improvement: '模拟审稿后再修订',
};
const features = [
  {
    icon: <ApartmentOutlined />,
    number: '01',
    title: '方法，拆到可理解。',
    body: '从论文中提取问题定义、模型结构与关键假设，把方法组织成有来源的 Wiki 条目，方便 Agent 理解与比较。',
    to: '/libraries/paradigms',
    cta: '查看方法范式',
  },
  {
    icon: <ExperimentOutlined />,
    number: '02',
    title: '实验，留下设计依据。',
    body: '整理数据划分、基线、消融与评估指标，让 Agent 参考已有研究如何验证一个结论，再设计自己的实验。',
    to: '/libraries/paradigms',
    cta: '查看实验范式',
  },
  {
    icon: <BookOutlined />,
    number: '03',
    title: '画图，读懂表达方式。',
    body: '把图表与原文证据关联起来，整理曲线、对比图和方法图的表达方式，为 Agent 绘图提供可参考的范式。',
    to: '/libraries/paradigms',
    cta: '查看图表资料',
  },
  {
    icon: <AuditOutlined />,
    number: '04',
    title: '写作，复用论证思路。',
    body: '梳理论文的问题动机、证据组织和章节结构，让 Agent 学习如何把方法与实验写成清晰的科学论证。',
    to: '/libraries/paradigms',
    cta: '浏览论文 Wiki',
  },
];

function useReveal() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const items = ref.current?.querySelectorAll('[data-reveal]') || [];
    if (typeof IntersectionObserver === 'undefined') {
      items.forEach((item) => item.classList.add('is-shown'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-shown');
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.08 },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);
  return ref;
}

export function Landing() {
  const queryClient = useQueryClient();
  const charge = useChargeNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const root = useReveal();
  const enter = (event: MouseEvent<HTMLAnchorElement>, to = '/projects') => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    charge({
      to,
      from: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
      tasks: [
        {
          label: '研究引擎',
          run: () => queryClient.fetchQuery({ queryKey: ['health'], queryFn: api.health }),
        },
        {
          label: '研究项目',
          run: () => queryClient.fetchQuery({ queryKey: ['projects'], queryFn: api.projects }),
        },
        { label: '界面字体', run: () => document.fonts.ready },
      ],
    });
  };
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);
  return (
    <div className="landing" ref={root}>
      <a className="landing-skip" href="#landing-main">
        跳至主要内容
      </a>
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <div className="landing-brand-group">
            <Link to="/" className="landing-brand" aria-label="BatteryScientist 首页">
              <BrandSymbol className="landing-brand-symbol" />
              BatteryScientist
            </Link>
            <a
              className="landing-hku"
              href="https://www.hku.hk/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="香港大学 The University of Hong Kong"
            >
              <img src="/hku-crest.svg" alt="香港大学校徽" width="32" height="36" />
            </a>
          </div>
          <nav
            id="landing-navigation"
            className={menuOpen ? 'is-open' : ''}
            aria-label="首页导航"
            onClick={() => setMenuOpen(false)}
          >
            <a href="#research-loop">研究流程</a>
            <a href="#pipeline">agentworkflow</a>
            <a href="#features">电池范式库</a>
            <a href="#resources">电池资源库</a>
          </nav>
          <a href="/projects" className="landing-nav-cta" onClick={(e) => enter(e)}>
            进入工作台 <ArrowRightOutlined />
          </a>
          <button
            className="landing-menu"
            aria-label={menuOpen ? '关闭导航' : '打开导航'}
            aria-controls="landing-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <CloseOutlined /> : <MenuOutlined />}
          </button>
        </div>
      </header>
      <main id="landing-main">
        <ResearchStory>
          <section className="landing-hero">
            <div className="landing-hero-grid landing-wrap">
              <div className="landing-hero-copy">
                <p className="landing-label">
                  <span />
                  BATTERY SCIENCE. CONNECTED.
                </p>
                <h1>
                  从一个研究问题，
                  <br />
                  <em>走完研究的全程。</em>
                </h1>
                <p className="landing-lead">
                  把文献、数据、实验与写作连接起来。
                  <br />让 Agent 推进研究，让你专注下一次发现。
                </p>
                <div className="landing-actions">
                  <a href="/projects" className="landing-cta" onClick={(e) => enter(e)}>
                    进入工作台 <ArrowRightOutlined />
                  </a>
                  <a href="#research-loop" className="landing-ghost">
                    探索研究流程 <ArrowDownOutlined />
                  </a>
                </div>
                <div className="landing-hero-note">
                  <span />
                  为电池研究而构建 · 从问题到可复现的论文
                </div>
              </div>
              <ResearchDiagram />
            </div>
            <div className="landing-hero-bottom landing-wrap">
              <span>ONE QUESTION. A COMPLETE RESEARCH JOURNEY.</span>
              <a href="#research-loop">
                向下探索 <ArrowDownOutlined />
              </a>
            </div>
          </section>

          <ResearchLoop />
        </ResearchStory>

        <section id="pipeline" className="landing-section landing-light">
          <div className="landing-wrap">
            <div className="landing-section-head" data-reveal>
              <p className="landing-label">01 / THE RESEARCH LOOP</p>
              <h2>
                一个问题。
                <br />
                一条完整的研究路径。
              </h2>
              <p>
                从第一篇参考文献，到最后一轮论文修订。
                <br />
                11 个研究阶段，把想法一步步变成可查看、可追溯的成果。
              </p>
            </div>
            <div className="landing-process" data-reveal>
              <div>
                <span>01—04</span>
                <h3>找到值得研究的问题</h3>
                <p>文献与数据检索，生成创意，评审并精炼方案。</p>
              </div>
              <ArrowRightOutlined />
              <div>
                <span>05—06</span>
                <h3>让想法接受实验检验</h3>
                <p>制定实验计划，编写代码，运行实验与评估。</p>
              </div>
              <ArrowRightOutlined />
              <div>
                <span>07—11</span>
                <h3>把证据组织成论文</h3>
                <p>规划论证、绘制图表、写作编译，再审阅与改进。</p>
              </div>
            </div>
            <ol className="landing-pipeline" data-reveal>
              {artifactStages.map((stage, index) => (
                <li key={stage.id}>
                  <span className="landing-stage-index">{String(index + 1).padStart(2, '0')}</span>
                  <strong>{stage.label}</strong>
                  <small>{stageNotes[stage.id]}</small>
                </li>
              ))}
              <li className="landing-stage-goal">
                <CheckOutlined />
                <strong>可复现的论文</strong>
                <small>代码、数据与 PDF 一起交付</small>
              </li>
            </ol>
            <p className="landing-section-foot">
              <span />
              可从任意阶段开始，也可在关键节点暂停。研究的节奏，由你决定。
            </p>
          </div>
        </section>

        <section id="research-data" className="landing-section landing-data">
          <div className="landing-wrap landing-data-grid">
            <div className="landing-data-copy" data-reveal>
              <p className="landing-label">02 / GROUNDED IN DATA</p>
              <h2>
                好的研究，
                <br />
                从真实的数据开始。
              </h2>
              <p>
                从循环曲线到健康状态，从数据检索到实验评估。把电池的每一次充放电，变成下一步研究的线索。
              </p>
              <div className="landing-methods">
                <span>循环老化</span>
                <span>健康状态</span>
                <span>寿命预测</span>
              </div>
              <Link className="landing-text-link" to="/libraries/battery">
                探索电池资源库 <ArrowRightOutlined />
              </Link>
            </div>
            <div className="landing-instrument" data-reveal>
              <div className="instrument-top">
                <span>BATTERY CYCLING / LIVE PREVIEW</span>
                <span className="instrument-dot" />
              </div>
              <CycleLab />
              <div className="instrument-caption">
                <span>DISCHARGE → DEGRADATION → INSIGHT</span>
                <span>Fig. 02</span>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="landing-section landing-light">
          <div className="landing-wrap">
            <div className="landing-section-head" data-reveal>
              <p className="landing-label">03 / BATTERY PARADIGM LIBRARY</p>
              <h2>
                站在巨人的肩膀上，
                <br />
                开启新的研究。
              </h2>
              <p>
                将已有文章整理成相互关联的 Wiki，
                <br />
                提取方法、实验、绘图与写作，让 Agent 有据可循。
              </p>
            </div>
            <div className="landing-features" data-reveal>
              {features.map((feature) => (
                <article className="landing-feature" key={feature.number}>
                  <div className="landing-feature-top">
                    {feature.icon}
                    <span>{feature.number}</span>
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.body}</p>
                  <a href={feature.to} onClick={(e) => enter(e, feature.to)}>
                    {feature.cta}
                    <ArrowRightOutlined />
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="resources" className="landing-section landing-example">
          <div className="landing-wrap landing-example-grid">
            <div data-reveal>
              <p className="landing-label">04 / BATTERY RESOURCE LIBRARY</p>
              <h2>
                把人的经验，
                <br />
                交给 Agent 复用。
              </h2>
              <p>
                把研究者熟悉的数据说明、处理步骤、适用条件与检查要点整理成资源条目。让经验离开口头传授，成为
                Agent 可以查阅、引用和执行时参考的上下文。
              </p>
              <a
                href="/libraries/battery"
                className="landing-text-link"
                onClick={(e) => enter(e, '/libraries/battery')}
              >
                探索电池资源库 <ArrowRightOutlined />
              </a>
            </div>
            <div
              className="resource-preview"
              data-reveal
              aria-label="研究经验封装为 Agent 资源的示例"
            >
              <div className="resource-preview-head">
                <span className="resource-dot" />
                HUMAN EXPERIENCE → AGENT CONTEXT
              </div>
              <div className="resource-experience">
                <span className="resource-kicker">研究者的经验</span>
                <p>“比较不同电芯前，先确认测试条件和容量归一化方式，再检查数据划分。”</p>
              </div>
              <div className="resource-transfer">
                <ArrowDownOutlined />
                <span>整理成有边界、有步骤的资源</span>
              </div>
              <div className="resource-entry">
                <div className="resource-entry-title">
                  <BookOutlined />
                  <strong>跨电芯寿命研究 · 经验条目</strong>
                  <small>示例</small>
                </div>
                <dl>
                  <div>
                    <dt>适用条件</dt>
                    <dd>对比不同电芯或数据集的寿命表现</dd>
                  </div>
                  <div>
                    <dt>操作步骤</dt>
                    <dd>核对测试条件 → 统一容量口径 → 按电芯划分数据</dd>
                  </div>
                  <div>
                    <dt>检查要点</dt>
                    <dd>避免数据泄漏，记录异常与适用限制</dd>
                  </div>
                  <div>
                    <dt>来源依据</dt>
                    <dd>保留数据说明、文档与研究者备注</dd>
                  </div>
                </dl>
              </div>
              <div className="resource-agent">
                <span className="example-avatar">b.</span>
                <p>
                  <strong>Agent 在研究时查阅</strong>
                  <span>把经验带入数据选择、实验规划与结果检查。</span>
                </p>
                <CheckOutlined />
              </div>
              <small className="resource-disclaimer">资源组织方式示例，非实际运行记录。</small>
            </div>
          </div>
        </section>

        <section id="papers" className="landing-section landing-light landing-papers">
          <div className="landing-wrap">
            <div className="landing-section-head" data-reveal>
              <p className="landing-label">05 / RESEARCH IN PRACTICE</p>
              <h2>让研究，成为可阅读的成果。</h2>
              <p>探索 BatteryScientist 的研究稿。点击任意卡片，下载完整论文 PDF。</p>
            </div>
            <div className="landing-paper-grid" data-reveal>
              {showcasePapers.map((paper, index) => (
                <a
                  className="landing-paper-card"
                  href={`/papers/${paper.slug}.pdf`}
                  download={`${paper.slug}.pdf`}
                  key={paper.slug}
                  aria-label={`下载论文：${paper.title}（PDF）`}
                >
                  <div className={`landing-paper-cover paper-tone-${index % 3}`}>
                    <span className="landing-paper-badge">RESEARCH DRAFT</span>
                    <img
                      src={`/papers/${paper.slug}.jpg`}
                      alt={`${paper.title} · 论文首页`}
                      loading="lazy"
                      width="636"
                      height="900"
                    />
                    <span className="landing-paper-cover-action">
                      <DownloadOutlined />
                    </span>
                  </div>
                  <div className="landing-paper-body">
                    <div className="landing-paper-meta">
                      <span>{paper.category}</span>
                      <span>{String(index + 1).padStart(2, '0')}</span>
                    </div>
                    <h3>{paper.title}</h3>
                    <p>{paper.description}</p>
                    <div className="landing-paper-download">
                      <span>
                        下载论文 <DownloadOutlined />
                      </span>
                      <small>PDF · {paper.size}</small>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="landing-footer landing-wrap">
        <Link to="/" className="landing-brand">
          BatteryScientist<span className="footer-brand-dot">.</span>
        </Link>
        <p>连接问题、证据与发现。</p>
        <div>
          <Link to="/projects">研究工作台</Link>
          <Link to="/libraries/paradigms">电池范式库</Link>
          <Link to="/laboratory">物理实验室</Link>
        </div>
        <small>© {new Date().getFullYear()} BatteryScientist</small>
      </footer>
    </div>
  );
}
