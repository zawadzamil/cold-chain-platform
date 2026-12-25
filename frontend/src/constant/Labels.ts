import type { CargoType, IncidentType, RejectReason, RescueCaseStatus, ShipmentStatus, TemperatureZone, TruckStatus } from '../types/api';

export const ZONE_LABEL: Record<TemperatureZone, string> = { FROZEN: 'Frozen −20 °C', CHILLED: 'Chilled 2–8 °C' };
export const ZONE_SHORT_LABEL: Record<TemperatureZone, string> = { FROZEN: 'Frozen', CHILLED: 'Chilled' };
export const CARGO_LABEL: Record<CargoType, string> = { PHARMA: 'Pharma', SEAFOOD: 'Seafood', FOOD: 'Food' };

export const TRUCK_STATUS_LABEL: Record<TruckStatus, string> = { ACTIVE: 'Active', COOLING_FAILED: 'Cooling failed', BROKEN_DOWN: 'Broken down' };
export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = { BOOKED: 'Booked', AT_RISK: 'At risk', RESCUED: 'Rescued' };
export const INCIDENT_TYPE_LABEL: Record<IncidentType, string> = { TRAFFIC_DELAY: 'Traffic delay', COOLING_FAILURE: 'Cooling failure', BREAKDOWN: 'Breakdown' };
export const CASE_STATUS_LABEL: Record<RescueCaseStatus, string> = { OPEN: 'Needs a decision', APPROVED: 'Rescue approved', UNRESCUABLE: 'No safe truck' };

export const REJECT_REASON_LABEL: Record<RejectReason, string> = {
  SAME_TRUCK: 'This is the failed truck',
  NOT_ACTIVE: 'Out of service itself',
  OTHER_DESTINATION: 'Going to a different hub',
  WRONG_ZONE: 'No matching temperature zone',
  NO_FREE_SLOTS: 'No free slots in the right zone',
  TOO_FAR: 'More than 150 km away',
  MISSES_PICKUP: 'Would arrive after the pickup deadline',
  MISSES_DELIVERY: 'Would deliver after the cargo spoils',
  SPOILS_OWN_CARGO: 'The detour would spoil cargo already on board',
};

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  SHIPMENT_BOOKED: 'Booked shipment',
  INCIDENT_OPENED: 'Opened incident',
  RESCUE_APPROVED: 'Approved rescue',
  RESCUE_OVERRIDDEN: 'Overrode recommended rescue',
};
