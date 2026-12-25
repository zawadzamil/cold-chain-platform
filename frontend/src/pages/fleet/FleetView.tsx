import { Card, Flex, Table, type TableColumnsType, Typography } from 'antd';
import CapacityMeter from '../../components/common/CapacityMeter';
import LoadError from '../../components/common/LoadError';
import StatTile from '../../components/common/StatTile';
import StatusTag from '../../components/common/StatusTag';
import ReportProblemButton from '../../components/fleet/ReportProblemButton';
import PageContentWrapper from '../../components/layout/PageContentWrapper';
import { useOverviewQuery, useTrucksQuery } from '../../hooks/fleet/useFleetQuery';
import type { Truck } from '../../types/api';
import { formatDateTime, formatMinutes } from '../../utils/DateUtils';

const columns: TableColumnsType<Truck> = [
  {
    title: 'Truck',
    key: 'code',
    render: (_, { code, registrationNumber }) => (
      <>
        <Typography.Text strong>{code}</Typography.Text>
        <br />
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {registrationNumber}
        </Typography.Text>
      </>
    ),
  },
  { title: 'Route', key: 'route', render: (_, { origin, destination }) => `${origin.name} → ${destination.name}` },
  { title: 'Status', dataIndex: 'status', key: 'status', render: (status: Truck['status']) => <StatusTag status={status} /> },
  {
    title: 'Pallet slots',
    key: 'zones',
    render: (_, { zones }) => (
      <Flex vertical gap={8}>
        {zones.map((zone) => (
          <CapacityMeter key={zone.zone} {...zone} />
        ))}
      </Flex>
    ),
  },
  {
    title: 'Arrives',
    key: 'eta',
    render: (_, { etaAt, scheduledEtaAt }) => (
      <>
        {formatDateTime(etaAt)}
        {etaAt > scheduledEtaAt && (
          <>
            <br />
            <Typography.Text type="danger">{formatMinutes(etaAt - scheduledEtaAt)} late</Typography.Text>
          </>
        )}
      </>
    ),
  },
  { title: '', key: 'actions', align: 'right', render: (_, truck) => <ReportProblemButton truck={truck} /> },
];

const FleetView = () => {
  const { data: trucks, isLoading, error, refetch } = useTrucksQuery();
  const { data: overview, isLoading: overviewLoading } = useOverviewQuery();

  return (
    <PageContentWrapper title="Fleet" subtitle="Live space on every refrigerated truck">
      <LoadError error={error} onRetry={() => void refetch()} />
      <div className="stat-grid">
        <StatTile title="Active trucks" value={overview?.activeTrucks} loading={overviewLoading} />
        <StatTile title="Free frozen slots" value={overview?.freeSlots.FROZEN} loading={overviewLoading} />
        <StatTile title="Free chilled slots" value={overview?.freeSlots.CHILLED} loading={overviewLoading} />
        <StatTile title="Trucks out of service" value={overview?.failedTrucks} loading={overviewLoading} alert={!!overview?.failedTrucks} />
        <StatTile title="Rescues to decide" value={overview?.openCases} loading={overviewLoading} alert={!!overview?.openCases} />
      </div>
      <Card styles={{ body: { padding: 0 } }}>
        <Table rowKey="id" columns={columns} dataSource={trucks} loading={isLoading} pagination={false} scroll={{ x: 'max-content' }} />
      </Card>
    </PageContentWrapper>
  );
};

export default FleetView;
