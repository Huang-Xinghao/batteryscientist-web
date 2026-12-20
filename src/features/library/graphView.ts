import type { ParadigmGraph } from '../../api/client';

export const GRAPH_LIMIT = 160;
export const relationNames: Record<string, string> = {
  inspired_by: '启发自',
  tested_by: '对应实验',
  supports: '支持',
  contradicts: '存在矛盾',
  extends: '扩展',
  supersedes: '替代',
  shares_method: '共享方法',
  addresses_same_problem: '研究相同问题',
  may_apply_to: '可能适用于',
  derived_from: '源自',
  cites: '引用',
  uses: '使用',
  depends_on: '依赖',
  invalidates: '不支持',
  refutes: '反驳',
  addresses_gap: '解决研究缺口',
};
export const symmetricRelations = new Set(['shares_method', 'addresses_same_problem']);
export const graphTitle = (title: string) => title.replace(/^Paper-reported:\s*/, '论文实验：');

export function graphView(
  data: ParadigmGraph,
  category: string,
  search: string,
  active: string | undefined,
  expanded: boolean,
) {
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const adjacency = new Map<string, Set<string>>();
  for (const edge of data.edges) {
    for (const [a, b] of [
      [edge.source, edge.target],
      [edge.target, edge.source],
    ]) {
      if (!adjacency.has(a)) adjacency.set(a, new Set());
      adjacency.get(a)!.add(b);
    }
  }
  const query = search.trim().toLocaleLowerCase();
  const matching = new Set(
    data.nodes
      .filter(
        (n) =>
          (!category || n.category === category) &&
          (!query ||
            `${n.title} ${n.excerpt} ${n.tags.join(' ')}`.toLocaleLowerCase().includes(query)),
      )
      .map((n) => n.id),
  );
  const ranked = data.nodes
    .filter((n) => matching.has(n.id))
    .sort(
      (a, b) =>
        (adjacency.get(b.id)?.size || 0) - (adjacency.get(a.id)?.size || 0) ||
        a.title.localeCompare(b.title),
    );
  const visible = new Set<string>();
  const add = (id: string) => {
    if (byId.has(id) && visible.size < GRAPH_LIMIT) visible.add(id);
  };
  const focused = active && byId.has(active) && matching.has(active) ? active : undefined;
  if (focused) {
    add(focused);
    if (expanded) {
      const ideas = data.edges
        .filter((e) => e.type === 'inspired_by' && e.target === focused)
        .map((e) => e.source);
      for (const id of ideas) add(id);
      for (const edge of data.edges) {
        if (edge.type === 'tested_by' && (ideas.includes(edge.source) || edge.source === focused))
          add(edge.target);
      }
    }
    for (const id of adjacency.get(focused) || []) {
      if (!category || byId.get(id)?.category === category) add(id);
    }
  } else {
    for (const node of ranked.slice(0, 120)) add(node.id);
  }
  return {
    nodes: data.nodes.filter((n) => visible.has(n.id)),
    edges: data.edges.filter((e) => visible.has(e.source) && visible.has(e.target)),
    matching,
    results: ranked.slice(0, 80),
    focused,
  };
}
