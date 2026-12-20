import { Button } from 'antd';
import { CalibrationPlot } from './chat/CalibrationPlot';
import type { Calibration } from './chat/steps';

export type CalibrationSnapshot = Calibration & {
  template: string;
  evaluations: number;
  budget: number;
  submitted: boolean;
  changes: Record<string, [number, number]>;
  hypothesis: string;
  coverage?: number;
  capacity?: number;
  replay: boolean;
  validation?: { voltage_rmse_v: number; target_coverage: number };
};

export function CalibrationView({
  value,
  open,
}: {
  value: CalibrationSnapshot;
  open: (file: string) => void;
}) {
  const validation = value.validation;
  return (
    <section
      style={{ overflowY: 'auto', padding: '16px 20px', lineHeight: 1.75 }}
      aria-label="参数辨识详情"
    >
      <strong>
        {value.template} · {value.submitted ? '已选定模型' : '参数辨识'}
      </strong>
      <p>
        已评估 {value.evaluations} 次（上限 {value.budget}） · 最低电压 RMSE{' '}
        {value.best.toPrecision(3)} mV
      </p>
      <CalibrationPlot value={value} />
      <strong>
        {value.submitted ? '选定' : '最近成功'} · 第 {value.iteration} 次仿真
      </strong>
      <p>{value.hypothesis}</p>
      <p>
        电压 RMSE {value.rmse.toPrecision(3)} mV
        {value.coverage != null && ` · 覆盖率 ${(value.coverage * 100).toFixed(1)}%`}
        {value.capacity != null && ` · 容量误差 ${value.capacity.toPrecision(3)}%`}
        {value.replay && ' · 实测电流回放'}
      </p>
      {Object.keys(value.changes).length > 0 && (
        <>
          <strong>相对首次成功仿真的参数变化</strong>
          {Object.entries(value.changes).map(([key, [before, after]]) => (
            <div key={key}>
              {key}：{before} → {after}
            </div>
          ))}
        </>
      )}
      {value.submitted && (
        <>
          <h4>独立验证</h4>
          {validation ? (
            <p>
              电压 RMSE {(validation.voltage_rmse_v * 1000).toPrecision(3)} mV · 覆盖率{' '}
              {(validation.target_coverage * 100).toFixed(1)}%
            </p>
          ) : (
            <p>未提供独立验证结果</p>
          )}
          <Button onClick={() => open('REPORT.md')}>辨识报告</Button>{' '}
          <Button onClick={() => open('recovered-config.json')}>模型配置</Button>{' '}
          {validation && <Button onClick={() => open('validation-overlay.png')}>验证曲线</Button>}
        </>
      )}
    </section>
  );
}
