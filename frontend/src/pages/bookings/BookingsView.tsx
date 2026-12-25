import { PlusOutlined } from '@ant-design/icons';
import { Button, Card, Drawer, Empty, Flex, Input, Select, Table, type TableColumnsType, Typography } from 'antd';
import { useState } from 'react';
import BookingForm from '../../components/bookings/BookingForm';
import LoadError from '../../components/common/LoadError';
import StatusTag from '../../components/common/StatusTag';
import PageContentWrapper from '../../components/layout/PageContentWrapper';
import { CARGO_LABEL, SHIPMENT_STATUS_LABEL, ZONE_SHORT_LABEL } from '../../constant/Labels';
import useBookingsQuery from '../../hooks/bookings/useBookingsQuery';
import type { Shipment, ShipmentStatus } from '../../types/api';
import { formatDateTime } from '../../utils/DateUtils';

const columns: TableColumnsType<Shipment> = [
  {
    title: 'Shipment',
    key: 'reference',
    render: (_, { reference, customerName }) => (
      <>
        <Typography.Text strong>{reference}</Typography.Text>
        <br />
        <Typography.Text type="secondary">{customerName}</Typography.Text>
      </>
    ),
  },
  { title: 'Route', key: 'route', render: (_, { origin, destination }) => `${origin.name} → ${destination.name}` },
  { title: 'Cargo', key: 'cargo', render: (_, { cargoType, zone }) => `${CARGO_LABEL[cargoType]}, ${ZONE_SHORT_LABEL[zone].toLowerCase()}` },
  { title: 'Pallets', dataIndex: 'pallets', key: 'pallets', align: 'right' },
  {
    title: 'Trucks',
    key: 'allocations',
    render: (_, { allocations }) => allocations.map(({ truckId, truckCode, pallets }) => <div key={truckId}>{`${truckCode}: ${pallets}`}</div>),
  },
  { title: 'Spoils at', dataIndex: 'spoilageAt', key: 'spoilageAt', render: formatDateTime },
  { title: 'Status', dataIndex: 'status', key: 'status', render: (status: ShipmentStatus) => <StatusTag status={status} /> },
];

const BookingsView = () => {
  const [params, setParams] = useState<{ page: number; size: number; status?: ShipmentStatus; searchKey?: string }>({ page: 0, size: 10 });
  const [formOpen, setFormOpen] = useState(false);
  const { data, isLoading, error, refetch } = useBookingsQuery(params);

  return (
    <PageContentWrapper
      title="Bookings"
      subtitle="Every pallet of a shipment is booked, or none is"
      rightContent={
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setFormOpen(true)}>
          New booking
        </Button>
      }
    >
      <LoadError error={error} onRetry={() => void refetch()} />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={12} wrap style={{ padding: 16 }}>
          <Input.Search
            aria-label="Search bookings"
            placeholder="Reference or customer"
            allowClear
            onSearch={(searchKey) => setParams({ ...params, page: 0, searchKey: searchKey || undefined })}
            style={{ width: 260 }}
          />
          <Select<ShipmentStatus>
            aria-label="Filter by status"
            placeholder="Any status"
            allowClear
            value={params.status}
            onChange={(status) => setParams({ ...params, page: 0, status })}
            options={Object.entries(SHIPMENT_STATUS_LABEL).map(([value, label]) => ({ value: value as ShipmentStatus, label }))}
            style={{ width: 150 }}
          />
        </Flex>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data?.content}
          loading={isLoading}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No shipments match" /> }}
          pagination={{
            current: params.page + 1,
            pageSize: params.size,
            total: data?.totalElements,
            onChange: (page, size) => setParams({ ...params, page: page - 1, size }),
            style: { paddingInline: 16 },
          }}
        />
      </Card>
      <Drawer title="New booking" open={formOpen} onClose={() => setFormOpen(false)} width={480} destroyOnHidden>
        <BookingForm onClose={() => setFormOpen(false)} />
      </Drawer>
    </PageContentWrapper>
  );
};

export default BookingsView;
