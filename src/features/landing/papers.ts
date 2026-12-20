// Public landing-page research drafts; files and first-page previews live in public/papers.
export const showcasePapers = [
  {
    slug: 'attribute-routing',
    title: '属性文本路由能否改善电池早期寿命预测？',
    category: 'MATR · 属性文本',
    description: '在 MATR 数据上对照属性输入、专家路由与曲线预测，检验早期寿命预测中的实际收益。',
    size: '1.5 MB',
  },
  {
    slug: 'text-conditioned-experts',
    title: '文本条件混合专家与早期电池寿命预测',
    category: '多来源 · 混合专家',
    description: '结合电芯属性与循环 Transformer，比较不同观测预算下的寿命预测表现。',
    size: '0.4 MB',
  },
  {
    slug: 'incomplete-attributes',
    title: '不完整电池属性下的文本路由专家',
    category: '属性缺失 · 条件积分',
    description: '围绕缺失属性构建条件补全与专家路由，检验跨来源电池预测的适用边界。',
    size: '1.7 MB',
  },
  {
    slug: 'coordinate-tangent',
    title: '坐标切向分解与双路关系注意力',
    category: 'Tongji · 十循环预测',
    description: '从短循环前缀出发，分解波形变化并检验关系注意力的预测效果与机制。',
    size: '0.8 MB',
  },
  {
    slug: 'path-moment',
    title: '保留局部对应分歧能改善早期寿命预测吗？',
    category: 'Tongji · 受控检验',
    description: '通过路径变化矩 Transformer、机制对照与扰动实验，检查局部变化表征。',
    size: '0.8 MB',
  },
  {
    slug: 'cross-source-transfer',
    title: '跨来源早期寿命预测中的校准外信息',
    category: '跨来源 · 少标签迁移',
    description: '以仿射校准为参照，检验少量目标标签下的迁移收益、负结果与机制边界。',
    size: '0.8 MB',
  },
];
