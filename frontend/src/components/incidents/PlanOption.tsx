import { CheckOutlined } from '@ant-design/icons';
import { Button, Flex, Tag, Tooltip, Typography } from 'antd';
import type { RescueCase, RescuePlan } from '../../types/api';
import { formatMinutes, formatTime } from '../../utils/DateUtils';

interface Props {
  plan: RescuePlan;
  spoilageAt: RescueCase['shipment']['spoilageAt'];
  approving: boolean;
  disabled: boolean;
  onApprove: () => void;
}

const RANKED_BY = {
  AI: { label: 'Ranked by AI', hint: 'A local AI model ordered the plans and wrote the comment. Every plan had already passed the safety rules.' },
  RULES: { label: 'Ranked by rules', hint: 'Ordered by a fixed score: time to spare, distance, reliability and number of trucks.' },
};

const PlanOption = ({ plan, spoilageAt, approving, disabled, onApprove }: Props) => {
  const recommended = plan.rank === 1;
  const approved = plan.status === 'APPROVED';
  const rankedBy = RANKED_BY[plan.rankedBy];

  return (
    <div className={recommended || approved ? 'plan plan-recommended' : 'plan'}>
      <div className="plan-body">
        <Flex gap={8} align="center" wrap style={{ marginBottom: 6 }}>
          <Typography.Text strong>{plan.legs.map(({ truckCode, pallets }) => `${truckCode} takes ${pallets}`).join(', ')}</Typography.Text>
          {approved && <Tag color="success">Approved</Tag>}
          {!approved && recommended && <Tag color="blue">Recommended</Tag>}
          <Tooltip title={rankedBy.hint}>
            <Tag tabIndex={0}>{rankedBy.label}</Tag>
          </Tooltip>
        </Flex>
        {plan.legs.map((leg) => (
          <Typography.Text key={leg.truckId} type="secondary" className="numeric" style={{ display: 'block' }}>
            {leg.truckCode}: {leg.distanceKm} km away, picks up {formatTime(leg.pickupAt)}, delivers {formatTime(leg.deliverAt)} with{' '}
            {formatMinutes(spoilageAt - leg.deliverAt)} to spare
          </Typography.Text>
        ))}
        {plan.rankedBy === 'AI' && <Typography.Paragraph style={{ margin: '6px 0 0' }}>{plan.rationale}</Typography.Paragraph>}
      </div>
      {!approved && (
        <Button type={recommended ? 'primary' : 'default'} icon={<CheckOutlined />} loading={approving} disabled={disabled} onClick={onApprove}>
          {recommended ? 'Approve' : 'Choose instead'}
        </Button>
      )}
    </div>
  );
};

export default PlanOption;
