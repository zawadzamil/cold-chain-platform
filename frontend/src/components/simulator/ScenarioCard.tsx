import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { Button, Card, Divider, Flex, InputNumber, Space, Typography } from 'antd';
import { useState } from 'react';
import useSimulatorMutation from '../../hooks/simulator/useSimulatorMutation';
import type { SimulationReport } from '../../types/api';

export interface Scenario {
  path: string;
  title: string;
  problem: string;
  sizeField: string;
  sizeLabel: string;
  defaultSize: number;
  min: number;
  max: number;
  statusLabels: Record<string, string>;
}

const Report = ({ report, statusLabels }: { report: SimulationReport; statusLabels: Record<string, string> }) => (
  <>
    <Divider style={{ marginBlock: 16 }} />
    <Flex gap={28} wrap className="numeric" style={{ marginBottom: 12 }}>
      {Object.entries(report.statusCounts).map(([status, count]) => (
        <div key={status}>
          <Typography.Text strong style={{ fontSize: 20 }}>
            {count}
          </Typography.Text>
          <br />
          <Typography.Text type="secondary">{statusLabels[status] ?? `HTTP ${status}`}</Typography.Text>
        </div>
      ))}
      <div>
        <Typography.Text strong style={{ fontSize: 20 }}>
          {report.p95Ms} ms
        </Typography.Text>
        <br />
        <Typography.Text type="secondary">95% answered within</Typography.Text>
      </div>
    </Flex>
    <ul className="check-list">
      {report.checks.map(({ label, passed }) => (
        <li key={label}>
          {passed ? <CheckCircleFilled style={{ color: '#067647' }} /> : <CloseCircleFilled style={{ color: '#b42318' }} />}
          <span>
            {label}
            {!passed && <strong> (failed)</strong>}
          </span>
        </li>
      ))}
    </ul>
  </>
);

interface Props {
  scenario: Scenario;
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
}

const ScenarioCard = ({ scenario, busy, onBusyChange }: Props) => {
  const { runMutation } = useSimulatorMutation();
  const [size, setSize] = useState(scenario.defaultSize);

  const run = () => {
    onBusyChange(true);
    runMutation.mutate({ scenario: scenario.path, data: { [scenario.sizeField]: size } }, { onSettled: () => onBusyChange(false) });
  };

  return (
    <Card title={scenario.title}>
      <Typography.Paragraph type="secondary">{scenario.problem}</Typography.Paragraph>
      <Flex gap={12} wrap justify="space-between" align="center">
        <Space>
          <label htmlFor={scenario.path}>{scenario.sizeLabel}</label>
          <InputNumber
            id={scenario.path}
            min={scenario.min}
            max={scenario.max}
            precision={0}
            value={size}
            onChange={(value) => setSize(value ?? scenario.defaultSize)}
            style={{ width: 80 }}
          />
        </Space>
        <Button type="primary" loading={runMutation.isPending} disabled={busy} onClick={run}>
          Reset data and run
        </Button>
      </Flex>
      <div aria-live="polite">{runMutation.data && <Report report={runMutation.data} statusLabels={scenario.statusLabels} />}</div>
    </Card>
  );
};

export default ScenarioCard;
