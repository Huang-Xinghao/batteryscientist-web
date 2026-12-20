import { useId, useRef, useState, type ComponentProps, type Ref } from 'react';
import { Input, Popover } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import './research-input.css';

const skills = [
  ['literature', '文献调研', '检索并比较相关文献，给出可核查的来源和研究空白。'],
  ['dataset', '搜索电池数据集', '查找可用电池数据集，核对实验条件、字段和数据划分。'],
  ['idea', '生成科研创新点', '基于现有证据提出可检验的创新假设和验证方法。'],
  ['experiment', '设计并运行实验', '设计对照实验，确认资源和数据可用后执行并汇总结果。'],
  ['figure', '绘制科研图表', '根据已有结果绘制论文图表，保留绘图代码和数据来源。'],
  ['paper', '撰写论文', '根据已有证据撰写论文，标明缺失的实验或引用。'],
  ['review', '模拟审稿', '从创新性、实验设计和可复现性审阅论文并列出修改建议。'],
  ['simulation', '电池物理仿真', '建立电池物理仿真，说明参数、边界条件和验证方案。'],
  ['calibration', '电化学参数辨识', '使用目标曲线辨识电化学参数，报告拟合误差与不确定性。'],
];

type Props = Omit<ComponentProps<typeof Input.TextArea>, 'onChange' | 'value' | 'ref'> & {
  value: string;
  onValue: (value: string) => void;
  ref?: Ref<{ focus: () => void }>;
};

export function ResearchInput({ value, onValue, ref, onKeyDown, ...props }: Props) {
  const id = useId();
  const target = useRef<HTMLTextAreaElement | null>(null);
  const [cursor, setCursor] = useState(-1);
  const [index, setIndex] = useState(0);
  const token =
    cursor < 0
      ? null
      : value.slice(0, cursor).match(/(?:^|[\s，。；：、（\u3400-\u9fff])(@[^\s@]*|\/[^\s@/]*)$/u);
  const query = token?.[1].slice(1) ?? '';
  const mention = token?.[1].startsWith('@') ?? false;
  const datasets = useQuery({
    queryKey: ['dataset-catalog'],
    queryFn: api.datasets,
    enabled: mention,
    staleTime: 60000,
  });
  const matches = (text: string) => text.toLowerCase().includes(query.toLowerCase());
  const options = mention
    ? (datasets.data ?? [])
        .filter(({ name }) => matches(name))
        .map(({ name, samples }) => ({ label: name, kind: `${samples} 个样本`, text: `@${name}` }))
    : skills
        .filter(([name, label]) => matches(`${name} ${label}`))
        .map(([name, label, text]) => ({ label, kind: `/${name}`, text }));
  const selected = Math.min(index, options.length - 1);
  function insert(text: string) {
    const before = value.slice(0, cursor - query.length - 1) + text + ' ';
    const next = before + value.slice(cursor);
    if (props.maxLength && next.length > props.maxLength) return;
    onValue(next);
    setCursor(-1);
    requestAnimationFrame(() => {
      target.current?.focus();
      target.current?.setSelectionRange(before.length, before.length);
    });
  }
  function update(element: HTMLTextAreaElement) {
    target.current = element;
    setCursor(element.selectionStart === element.selectionEnd ? element.selectionStart : -1);
    setIndex(0);
  }
  const menu = (
    <div
      className="research-options"
      id={id}
      role="listbox"
      aria-label={mention ? '选择数据集' : '科研指令'}
    >
      {mention && <p>选择数据集</p>}
      {options.map((option, position) => (
        <button
          type="button"
          key={`${option.kind}-${position}`}
          role="option"
          id={`${id}-${position}`}
          aria-selected={position === selected}
          tabIndex={-1}
          title={option.text}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert(option.text)}
        >
          <small>{option.kind}</small>
          <span>{option.label}</span>
        </button>
      ))}
      {!options.length && (
        <p>
          {mention && datasets.isFetching
            ? '正在读取数据集…'
            : mention && datasets.isError
              ? '数据集暂时不可用'
              : '没有匹配项'}
        </p>
      )}
    </div>
  );
  return (
    <Popover
      open={!!token}
      placement={props.id === 'question' ? 'bottomLeft' : 'topLeft'}
      arrow={false}
      content={menu}
    >
      <div className="research-anchor">
        <Input.TextArea
          {...props}
          ref={(element) => {
            if (typeof ref === 'function') ref(element);
            else if (ref) ref.current = element;
          }}
          value={value}
          aria-controls={token ? id : undefined}
          aria-activedescendant={token && selected >= 0 ? `${id}-${selected}` : undefined}
          onChange={(event) => {
            onValue(event.target.value);
            update(event.target);
          }}
          onClick={(event) => update(event.currentTarget)}
          onBlur={() => setCursor(-1)}
          onKeyUp={(event) => {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
              update(event.currentTarget);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (
              token &&
              ['ArrowDown', 'ArrowUp', 'Escape', 'Enter', 'Tab'].includes(event.key) &&
              !event.shiftKey &&
              !event.ctrlKey &&
              !event.metaKey
            ) {
              if (event.key === 'Tab' && !options.length) return;
              event.preventDefault();
              if (event.key === 'Escape') setCursor(-1);
              else if (event.key === 'Enter' || event.key === 'Tab') {
                if (selected >= 0) insert(options[selected].text);
              } else if (options.length) {
                const next =
                  (selected + (event.key === 'ArrowDown' ? 1 : -1) + options.length) %
                  options.length;
                setIndex(next);
                document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
              }
              return;
            }
            onKeyDown?.(event);
          }}
        />
      </div>
    </Popover>
  );
}
