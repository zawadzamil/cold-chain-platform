import { ZONE_SHORT_LABEL } from '../../constant/Labels';
import { ZONE_COLOR } from '../../theme/light';
import type { TruckZone } from '../../types/api';

const CapacityMeter = ({ zone, booked, capacity }: TruckZone) => (
  <div className="capacity-meter">
    <div className="capacity-meter-label">
      <span>{ZONE_SHORT_LABEL[zone]}</span>
      <span className="numeric">
        {booked} of {capacity} booked
      </span>
    </div>
    <div
      className="capacity-meter-track"
      role="meter"
      aria-label={`${ZONE_SHORT_LABEL[zone]} slots booked`}
      aria-valuenow={booked}
      aria-valuemin={0}
      aria-valuemax={capacity}
    >
      <div className="capacity-meter-fill" style={{ width: `${(booked / capacity) * 100}%`, background: ZONE_COLOR[zone] }} />
    </div>
  </div>
);

export default CapacityMeter;
