import { Alert, Button, Card, Collapse, Flex, Input, Modal, Space, Typography } from 'antd';
import { useState } from 'react';
import { CARGO_LABEL, REJECT_REASON_LABEL, ZONE_SHORT_LABEL } from '../../constant/Labels';
import useNow from '../../hooks/common/useNow';
import useRescueMutation from '../../hooks/incidents/useRescueMutation';
import type { RescueCase, RescuePlan } from '../../types/api';
import { formatDateTime, formatElapsed, formatMinutes, formatTime } from '../../utils/DateUtils';
import StatusTag from '../common/StatusTag';
import PlanOption from './PlanOption';

const Deadline = ({ rescueCase, now }: { rescueCase: RescueCase; now: number }) => {
  const { pickupDeadlineAt, shipment } = rescueCase;
  const [label, deadline] = pickupDeadlineAt ? ['Collect by', pickupDeadlineAt] : ['Deliver by', shipment.spoilageAt];
  const left = deadline - now;
  return (
    <Typography.Text type={left < 30 * 60_000 ? 'danger' : undefined} className="numeric">
      {label} {formatTime(deadline)} ({left > 0 ? `${formatMinutes(left)} left` : 'missed'})
    </Typography.Text>
  );
};

const RescueCaseCard = ({ rescueCase, openedAt }: { rescueCase: RescueCase; openedAt: number }) => {
  const { shipment, status, plans, rejected, pallets, approvedBy, approvedAt } = rescueCase;
  const now = useNow();
  const { approveMutation, replanMutation } = useRescueMutation(rescueCase);
  const [override, setOverride] = useState<{ plan: RescuePlan; version: number } | null>(null);
  const [reason, setReason] = useState('');

  const choose = (plan: RescuePlan) => {
    if (plan.rank === 1) return approveMutation.mutate({ plan, version: rescueCase.version });
    setReason('');
    // The version is kept too, so a plan replaced while the dialog is open is refused.
    setOverride({ plan, version: rescueCase.version });
  };

  return (
    <Card
      title={
        <Space wrap>
          {shipment.reference}
          <Typography.Text type="secondary" style={{ fontWeight: 400 }}>
            {pallets} pallets, {CARGO_LABEL[shipment.cargoType].toLowerCase()}, {ZONE_SHORT_LABEL[shipment.zone].toLowerCase()}
          </Typography.Text>
        </Space>
      }
      extra={<StatusTag status={`CASE_${status}`} />}
      style={{ marginBottom: 16 }}
    >
      {status === 'APPROVED' ? (
        <Typography.Paragraph>
          Approved by {approvedBy} at {formatTime(approvedAt!)}, {formatElapsed(approvedAt! - openedAt)} after the incident opened.
        </Typography.Paragraph>
      ) : (
        <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 14 }}>
          <span>
            <Deadline rescueCase={rescueCase} now={now} />
            <Typography.Text type="secondary"> · Spoils {formatDateTime(shipment.spoilageAt)}</Typography.Text>
          </span>
          <Button size="small" loading={replanMutation.isPending} onClick={() => replanMutation.mutate()}>
            Search again
          </Button>
        </Flex>
      )}

      {status === 'UNRESCUABLE' && (
        <Alert
          type="error"
          showIcon
          message="No truck can take this cargo safely right now"
          description="The reasons are listed below. Search again when trucks free up."
        />
      )}
      {plans.map((plan) => (
        <PlanOption
          key={plan.id}
          plan={plan}
          spoilageAt={shipment.spoilageAt}
          approving={approveMutation.isPending && approveMutation.variables.plan.id === plan.id}
          disabled={approveMutation.isPending}
          onApprove={() => choose(plan)}
        />
      ))}

      {rejected.length > 0 && (
        <Collapse
          ghost
          size="small"
          style={{ marginTop: 8 }}
          defaultActiveKey={status === 'UNRESCUABLE' ? 'rejected' : undefined}
          items={[
            {
              key: 'rejected',
              label: `Why ${rejected.length} other trucks were ruled out`,
              children: rejected.map(({ truckCode, reason: why }) => (
                <div key={truckCode}>
                  <Typography.Text strong>{truckCode}</Typography.Text> {REJECT_REASON_LABEL[why]}
                </div>
              )),
            },
          ]}
        />
      )}

      <Modal
        title={`Choose ${override?.plan.legs.map(({ truckCode }) => truckCode).join(' and ')} instead?`}
        open={override !== null}
        okText="Approve this plan"
        okButtonProps={{ disabled: !reason.trim() }}
        confirmLoading={approveMutation.isPending}
        onOk={() => override && approveMutation.mutate({ ...override, reason }, { onSettled: () => setOverride(null) })}
        onCancel={() => setOverride(null)}
      >
        <label htmlFor={`reason-${rescueCase.id}`}>Reason, kept in the audit trail</label>
        <Input.TextArea id={`reason-${rescueCase.id}`} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} autoFocus />
      </Modal>
    </Card>
  );
};

export default RescueCaseCard;
