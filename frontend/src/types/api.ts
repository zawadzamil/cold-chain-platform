export type TemperatureZone = 'FROZEN' | 'CHILLED';
export type TruckStatus = 'ACTIVE' | 'COOLING_FAILED' | 'BROKEN_DOWN';
export type ShipmentStatus = 'BOOKED' | 'AT_RISK' | 'RESCUED';
export type CargoType = 'PHARMA' | 'SEAFOOD' | 'FOOD';
export type IncidentType = 'TRAFFIC_DELAY' | 'COOLING_FAILURE' | 'BREAKDOWN';
export type IncidentStatus = 'OPEN' | 'RESOLVED';
export type RescueCaseStatus = 'OPEN' | 'APPROVED' | 'UNRESCUABLE';
export type AlertType = 'TEMPERATURE' | 'BREAKDOWN' | 'TRAFFIC_DELAY';
export type RejectReason =
  'SAME_TRUCK' | 'NOT_ACTIVE' | 'OTHER_DESTINATION' | 'WRONG_ZONE' | 'NO_FREE_SLOTS' | 'TOO_FAR' | 'MISSES_PICKUP' | 'MISSES_DELIVERY' | 'SPOILS_OWN_CARGO';

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface Hub {
  code: string;
  name: string;
}

export interface TruckZone {
  zone: TemperatureZone;
  capacity: number;
  booked: number;
}

export interface Truck {
  id: string;
  code: string;
  registrationNumber: string;
  origin: Hub;
  destination: Hub;
  status: TruckStatus;
  etaAt: number;
  scheduledEtaAt: number;
  reliability: number;
  zones: TruckZone[];
}

export interface Overview {
  activeTrucks: number;
  failedTrucks: number;
  freeSlots: Record<TemperatureZone, number>;
  openIncidents: number;
  openCases: number;
}

export interface Shipment {
  id: string;
  reference: string;
  customerName: string;
  cargoType: CargoType;
  zone: TemperatureZone;
  pallets: number;
  origin: Hub;
  destination: Hub;
  spoilageAt: number;
  status: ShipmentStatus;
  createdAt: number;
  allocations: { truckId: string; truckCode: string; pallets: number; source: 'BOOKING' | 'RESCUE' }[];
}

export interface CreateShipment {
  reference: string;
  customerName: string;
  cargoType: CargoType;
  zone: TemperatureZone;
  pallets: number;
  originHubCode: string;
  destinationHubCode: string;
  spoilageAt: number;
}

export interface CreateAlert {
  eventId: string;
  truckCode: string;
  type: AlertType;
  zone?: TemperatureZone;
  temperatureC?: number;
  delayMinutes?: number;
  recordedAt: number;
}

export interface IncidentSummary {
  id: string;
  type: IncidentType;
  status: IncidentStatus;
  alertCount: number;
  openedAt: number;
  truck: { id: string; code: string; status: TruckStatus };
  totalCases: number;
  openCases: number;
}

export interface RescuePlan {
  id: string;
  rank: number;
  score: number;
  rationale: string;
  rankedBy: 'RULES' | 'AI';
  status: 'PROPOSED' | 'APPROVED';
  legs: { truckId: string; truckCode: string; pallets: number; distanceKm: number; pickupAt: number; deliverAt: number }[];
}

export interface RescueCase {
  id: string;
  incidentId: string;
  shipment: Pick<Shipment, 'id' | 'reference' | 'customerName' | 'cargoType' | 'zone' | 'status' | 'spoilageAt'>;
  pallets: number;
  pickupDeadlineAt: number | null;
  status: RescueCaseStatus;
  version: number;
  plannedAt: number | null;
  approvedBy: string | null;
  approvedAt: number | null;
  plans: RescuePlan[];
  rejected: { truckCode: string; reason: RejectReason }[];
}

export type IncidentDetail = Omit<IncidentSummary, 'totalCases' | 'openCases'> & { cases: RescueCase[] };

export interface ApproveRescue {
  planId: string;
  version: number;
  actor: string;
  reason?: string;
}

export interface AuditLog {
  id: string;
  createdAt: number;
  actor: string;
  action: string;
  outcome: 'ACCEPTED' | 'REFUSED';
  entityType: string;
  entityId: string;
  details: {
    reference?: string;
    truckCode?: string;
    type?: IncidentType;
    allocations?: { truckCode: string; pallets: number }[];
    legs?: { truckCode: string; pallets: number }[];
    reason?: string;
    refusedBecause?: string;
  };
}

export interface SimulationReport {
  sent: number;
  statusCounts: Record<string, number>;
  p50Ms: number;
  p95Ms: number;
  durationMs: number;
  checks: { label: string; passed: boolean }[];
}
