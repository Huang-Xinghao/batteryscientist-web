import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { PushpinFilled, PushpinOutlined, SearchOutlined } from '@ant-design/icons';
import { active, api } from '../api/client';
import { sortProjects } from '../features/projects/projectOrder';
import { useRailPreference } from './useRailPreference';

export function ProjectShortcuts() {
  const { pathname } = useLocation();
  const [search, setSearch] = useState('');
  const [savedPins, savePins] = useRailPreference('pins', '');
  const pins = new Set(savedPins.split(',').filter(Boolean));
  const projects = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const recent = useMemo(() => sortProjects(projects.data ?? [], 'updated'), [projects.data]);
  const matches = recent.filter((project) =>
    `${project.name} ${project.state.project_goal ?? ''}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  function togglePin(id: string) {
    const next = new Set(pins);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    savePins([...next].join(','));
  }
  return (
    <section className="rail-projects" aria-label="项目快捷导航">
      <label>
        <SearchOutlined />
        <input
          type="search"
          aria-label="搜索侧栏项目"
          placeholder="搜索研究"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <div className="rail-list">
        {projects.isError ? (
          <button onClick={() => projects.refetch()}>重新加载项目</button>
        ) : projects.isPending ? (
          '正在加载…'
        ) : (
          !matches.length && (search ? '没有匹配的研究' : '暂无研究')
        )}
        {[true, false].map((pinned) => {
          const group = matches.filter((project) => pins.has(project.id) === pinned);
          return (
            group.length > 0 && (
              <div key={String(pinned)}>
                <h3>{pinned ? '置顶研究' : '最近研究'}</h3>
                {group.map((project) => {
                  const to = `/projects/${project.id}`;
                  return (
                    <div key={project.id} className="rail-project">
                      <Link
                        to={to}
                        aria-current={pathname === to ? 'page' : undefined}
                        title={project.name}
                      >
                        <span className={active(project.status) ? 'running' : ''} />
                        {project.name}
                      </Link>
                      <button
                        aria-label={`${pinned ? '取消置顶' : '置顶'} ${project.name}`}
                        onClick={() => togglePin(project.id)}
                      >
                        {pinned ? <PushpinFilled /> : <PushpinOutlined />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          );
        })}
      </div>
    </section>
  );
}
