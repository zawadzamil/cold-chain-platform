import { Alert, Button, DatePicker, Flex, Form, Input, InputNumber, Result, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { CARGO_LABEL, ZONE_LABEL } from '../../constant/Labels';
import useBookingMutation from '../../hooks/bookings/useBookingMutation';
import { useHubsQuery } from '../../hooks/fleet/useFleetQuery';
import type { CreateShipment } from '../../types/api';
import { createId, getErrorMessage } from '../../utils/GenericUtils';

type FormValues = Omit<CreateShipment, 'spoilageAt'> & { spoilageAt: Dayjs };

const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

const BookingForm = ({ onClose }: { onClose: () => void }) => {
  const [form] = Form.useForm<FormValues>();
  // One key for as long as the form is open: if a request times out, sending it again cannot book twice.
  const [idempotencyKey] = useState(() => createId('booking'));
  const { data: hubs, isLoading: hubsLoading } = useHubsQuery();
  const { mutate, data: shipment, error, isPending } = useBookingMutation();
  const hubOptions = hubs?.map(({ code, name }) => ({ value: code, label: name }));

  if (shipment) {
    const trucks = shipment.allocations.map(({ truckCode, pallets }) => `${pallets} on ${truckCode}`).join(', ');
    return (
      <Result
        status="success"
        title={`${shipment.reference} is booked`}
        subTitle={`All ${shipment.pallets} pallets have space: ${trucks}.`}
        extra={
          <Button type="primary" onClick={onClose}>
            Done
          </Button>
        }
      />
    );
  }

  return (
    <Form
      form={form}
      layout="vertical"
      requiredMark={false}
      initialValues={{
        cargoType: 'SEAFOOD',
        zone: 'FROZEN',
        pallets: 10,
        originHubCode: 'DHK',
        destinationHubCode: 'SYL',
        spoilageAt: dayjs().add(12, 'hour'),
      }}
      onFinish={(values) => mutate({ data: { ...values, spoilageAt: values.spoilageAt.valueOf() }, idempotencyKey })}
    >
      {error && <Alert type="error" showIcon message={getErrorMessage(error)} style={{ marginBottom: 16 }} />}
      <Form.Item name="reference" label="Shipment reference" rules={[{ required: true, whitespace: true, message: 'Enter the partner’s shipment reference' }]}>
        <Input placeholder="ERP-20451" maxLength={100} autoFocus />
      </Form.Item>
      <Form.Item name="customerName" label="Customer" rules={[{ required: true, whitespace: true, message: 'Enter the customer name' }]}>
        <Input placeholder="Bay Fresh Exports" maxLength={200} />
      </Form.Item>
      <Flex gap={16}>
        <Form.Item name="originHubCode" label="From" style={{ flex: 1 }}>
          <Select options={hubOptions} loading={hubsLoading} />
        </Form.Item>
        <Form.Item
          name="destinationHubCode"
          label="To"
          dependencies={['originHubCode']}
          style={{ flex: 1 }}
          rules={[
            ({ getFieldValue }) => ({
              validator: (_, value) => (value === getFieldValue('originHubCode') ? Promise.reject(new Error('Choose a different hub')) : Promise.resolve()),
            }),
          ]}
        >
          <Select options={hubOptions} loading={hubsLoading} />
        </Form.Item>
      </Flex>
      <Flex gap={16}>
        <Form.Item name="cargoType" label="Cargo" style={{ flex: 1 }}>
          <Select options={toOptions(CARGO_LABEL)} />
        </Form.Item>
        <Form.Item name="zone" label="Temperature zone" style={{ flex: 1 }}>
          <Select options={toOptions(ZONE_LABEL)} />
        </Form.Item>
      </Flex>
      <Flex gap={16}>
        <Form.Item name="pallets" label="Pallets" style={{ flex: 1 }} rules={[{ required: true, message: 'Enter the number of pallets' }]}>
          <InputNumber min={1} max={500} precision={0} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="spoilageAt" label="Spoils at" style={{ flex: 1 }} rules={[{ required: true, message: 'Choose when the cargo spoils' }]}>
          <DatePicker showTime={{ format: 'HH:mm' }} format="D MMM, HH:mm" allowClear={false} style={{ width: '100%' }} />
        </Form.Item>
      </Flex>
      <Button type="primary" htmlType="submit" loading={isPending} block>
        Book all pallets
      </Button>
    </Form>
  );
};

export default BookingForm;
