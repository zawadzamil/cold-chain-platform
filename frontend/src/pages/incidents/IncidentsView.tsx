import { Button, Card, Empty, Table, type TableColumnsType } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import LoadError from '../../components/common/LoadError';
import StatusTag from '../../components/common/StatusTag';
import PageContentWrapper from '../../components/layout/PageContentWrapper';
import { INCIDENT_TYPE_LABEL } from '../../constant/Labels';
import { useIncidentsQuery } from '../../hooks/incidents/useIncidentsQuery';
import { ROUTES } from '../../routes/Routes';
import type { IncidentStatus, IncidentSummary } from '../../types/api';
import { formatDateTime } from '../../utils/DateUtils';

const columns: TableColumnsType<IncidentSummary> = [
  { title: 'Truck', key: 'truck', render: (_, { id, truck }) => <Link to={`${ROUTES.INCIDENTS}/${id}`}>{truck.code}</Link> },
  { title: 'Problem', key: 'type', render: (_, { type }) => INCIDENT_TYPE_LABEL[type] },
  { title: 'Opened', dataIndex: 'openedAt', key: 'openedAt', render: formatDateTime },
  { title: 'Alerts', dataIndex: 'alertCount', key: 'alertCount', align: 'right' },
  { title: 'Rescues to decide', key: 'cases', align: 'right', render: (_, { openCases, totalCases }) => `${openCases} of ${totalCases}` },
  { title: 'Status', dataIndex: 'status', key: 'status', render: (status: IncidentStatus) => <StatusTag status={status} /> },
];

const IncidentsView = () => {
  const [params, setParams] = useState({ page: 0, size: 10 });
  const { data, isLoading, error, refetch } = useIncidentsQuery(params);

  return (
    <PageContentWrapper title="Incidents" subtitle="Each failed truck becomes one incident, however many alerts it sends">
      <LoadError error={error} onRetry={() => void refetch()} />
      <Card styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data?.content}
          loading={isLoading}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No incidents. Report a problem from the Fleet page to see a rescue.">
                <Link to={ROUTES.FLEET}>
                  <Button>Go to Fleet</Button>
                </Link>
              </Empty>
            ),
          }}
          pagination={{
            current: params.page + 1,
            pageSize: params.size,
            total: data?.totalElements,
            onChange: (page, size) => setParams({ page: page - 1, size }),
            style: { paddingInline: 16 },
          }}
        />
      </Card>
    </PageContentWrapper>
  );
};

export default IncidentsView;
