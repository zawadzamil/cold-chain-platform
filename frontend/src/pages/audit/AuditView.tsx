import { Card, Table, type TableColumnsType, Typography } from 'antd';
import { useState } from 'react';
import LoadError from '../../components/common/LoadError';
import StatusTag from '../../components/common/StatusTag';
import PageContentWrapper from '../../components/layout/PageContentWrapper';
import { AUDIT_ACTION_LABEL, INCIDENT_TYPE_LABEL } from '../../constant/Labels';
import useAuditQuery from '../../hooks/audit/useAuditQuery';
import type { AuditLog } from '../../types/api';
import { formatTimeWithSeconds } from '../../utils/DateUtils';

const describe = ({ details }: AuditLog) => {
  const trucks = (details.allocations ?? details.legs)?.map(({ truckCode, pallets }) => `${pallets} on ${truckCode}`).join(', ');
  const subject = details.reference ?? (details.truckCode && details.type && `${details.truckCode}, ${INCIDENT_TYPE_LABEL[details.type].toLowerCase()}`);
  return [subject, trucks].filter(Boolean).join(': ');
};

const columns: TableColumnsType<AuditLog> = [
  { title: 'Time', dataIndex: 'createdAt', key: 'createdAt', render: formatTimeWithSeconds },
  { title: 'Who', dataIndex: 'actor', key: 'actor', render: (actor: string) => (actor === 'system' ? 'System' : actor) },
  { title: 'Action', dataIndex: 'action', key: 'action', render: (action: string) => AUDIT_ACTION_LABEL[action] ?? action },
  { title: 'Outcome', dataIndex: 'outcome', key: 'outcome', render: (outcome: AuditLog['outcome']) => <StatusTag status={outcome} /> },
  {
    title: 'Details',
    key: 'details',
    render: (_, log) => (
      <>
        {describe(log)}
        {log.details.reason && <div>Reason: {log.details.reason}</div>}
        {log.details.refusedBecause && <Typography.Text type="secondary">{log.details.refusedBecause}</Typography.Text>}
      </>
    ),
  },
];

const AuditView = () => {
  const [params, setParams] = useState({ page: 0, size: 20 });
  const { data, isLoading, error, refetch } = useAuditQuery(params);

  return (
    <PageContentWrapper title="Audit trail" subtitle="Every decision, including refused ones. The database blocks edits and deletions">
      <LoadError error={error} onRetry={() => void refetch()} />
      <Card styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={data?.content}
          loading={isLoading}
          scroll={{ x: 900 }}
          locale={{ emptyText: 'Nothing recorded yet. Bookings, incidents and rescue decisions appear here.' }}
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

export default AuditView;
