import { CheckCircleOutlined, CloseCircleOutlined, ExclamationCircleOutlined, StopOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import { CASE_STATUS_LABEL, SHIPMENT_STATUS_LABEL, TRUCK_STATUS_LABEL } from '../../constant/Labels';
import type { IncidentStatus, RescueCaseStatus, ShipmentStatus, TruckStatus } from '../../types/api';

const GOOD = { color: 'success', icon: <CheckCircleOutlined /> };
const WARNING = { color: 'warning', icon: <ExclamationCircleOutlined /> };
const CRITICAL = { color: 'error', icon: <CloseCircleOutlined /> };

const LOOK = {
  ACTIVE: { ...GOOD, label: TRUCK_STATUS_LABEL.ACTIVE },
  COOLING_FAILED: { ...CRITICAL, label: TRUCK_STATUS_LABEL.COOLING_FAILED },
  BROKEN_DOWN: { color: 'error', icon: <StopOutlined />, label: TRUCK_STATUS_LABEL.BROKEN_DOWN },
  BOOKED: { ...GOOD, label: SHIPMENT_STATUS_LABEL.BOOKED },
  AT_RISK: { ...WARNING, label: SHIPMENT_STATUS_LABEL.AT_RISK },
  RESCUED: { ...GOOD, label: SHIPMENT_STATUS_LABEL.RESCUED },
  OPEN: { ...WARNING, label: 'Open' },
  RESOLVED: { ...GOOD, label: 'Resolved' },
  CASE_OPEN: { ...WARNING, label: CASE_STATUS_LABEL.OPEN },
  CASE_APPROVED: { ...GOOD, label: CASE_STATUS_LABEL.APPROVED },
  CASE_UNRESCUABLE: { ...CRITICAL, label: CASE_STATUS_LABEL.UNRESCUABLE },
  ACCEPTED: { ...GOOD, label: 'Accepted' },
  REFUSED: { ...CRITICAL, label: 'Refused' },
};

type Status = TruckStatus | ShipmentStatus | IncidentStatus | `CASE_${RescueCaseStatus}` | 'ACCEPTED' | 'REFUSED';

const StatusTag = ({ status }: { status: Status }) => {
  const { color, icon, label } = LOOK[status];
  return (
    <Tag color={color} icon={icon} style={{ marginInlineEnd: 0 }}>
      {label}
    </Tag>
  );
};

export default StatusTag;
