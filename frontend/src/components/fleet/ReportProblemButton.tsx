import { Button, Dropdown } from 'antd';
import useAlertMutation from '../../hooks/fleet/useAlertMutation';
import type { Truck } from '../../types/api';

const LONG_DELAY_MINUTES = 420;

const ReportProblemButton = ({ truck }: { truck: Truck }) => {
  const { mutate, isPending } = useAlertMutation();
  const truckCode = truck.code;

  return (
    <Dropdown
      trigger={['click']}
      menu={{
        items: [
          { key: 'breakdown', label: 'Breakdown', onClick: () => mutate({ truckCode, type: 'BREAKDOWN' }) },
          {
            key: 'cooling',
            label: 'Cooling failure (sensor reads 15 °C)',
            onClick: () => mutate({ truckCode, type: 'TEMPERATURE', zone: truck.zones[0].zone, temperatureC: 15 }),
          },
          { key: 'delay', label: 'Traffic delay (7 hours)', onClick: () => mutate({ truckCode, type: 'TRAFFIC_DELAY', delayMinutes: LONG_DELAY_MINUTES }) },
        ],
      }}
    >
      <Button size="small" loading={isPending} aria-label={`Report a problem with ${truckCode}`}>
        Report problem
      </Button>
    </Dropdown>
  );
};

export default ReportProblemButton;
