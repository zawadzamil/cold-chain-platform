import { RescuePlanStatus } from '../../../enums/rescue-plan-status.enum';
import { RescueCase } from '../entities/rescue-case.entity';
import { RejectReason } from '../rescue-planner';

/** Expects the case with its shipment and plans loaded. */
export function serializeRescueCase(rescueCase: RescueCase, rejected: { truckCode: string; reason: RejectReason }[]) {
  const { shipment } = rescueCase;
  return {
    id: rescueCase.id,
    incidentId: rescueCase.incidentId,
    shipment: {
      id: shipment.id,
      reference: shipment.reference,
      customerName: shipment.customerName,
      cargoType: shipment.cargoType,
      zone: shipment.zone,
      status: shipment.status,
      spoilageAt: shipment.spoilageAt,
    },
    pallets: rescueCase.pallets,
    pickupDeadlineAt: rescueCase.pickupDeadlineAt,
    status: rescueCase.status,
    version: rescueCase.version,
    plannedAt: rescueCase.plannedAt,
    approvedBy: rescueCase.approvedBy,
    approvedAt: rescueCase.approvedAt,
    plans: rescueCase.plans
      .filter(({ status }) => status !== RescuePlanStatus.SUPERSEDED)
      .sort((a, b) => a.rank - b.rank)
      .map(({ id, rank, score, rationale, rankedBy, status, legs }) => ({ id, rank, score, rationale, rankedBy, status, legs })),
    rejected,
  };
}

export type RescueCaseResponse = ReturnType<typeof serializeRescueCase>;
