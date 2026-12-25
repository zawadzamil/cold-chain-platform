import { Card, Statistic } from 'antd';

interface Props {
  title: string;
  value?: number | string;
  loading?: boolean;
  alert?: boolean;
}

const StatTile = ({ title, value, loading, alert }: Props) => (
  <Card size="small">
    <Statistic title={title} value={value ?? '–'} loading={loading} valueStyle={{ fontSize: 26, color: alert ? '#b42318' : undefined }} />
  </Card>
);

export default StatTile;
