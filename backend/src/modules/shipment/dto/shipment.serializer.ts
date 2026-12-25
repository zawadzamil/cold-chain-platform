import { Shipment } from '../entities/shipment.entity';

/** Expects the shipment with its hubs and its active allocations and their trucks loaded. */
export function serializeShipment(shipment: Shipment) {
  const { originHub, destinationHub, allocations } = shipment;
  return {
    id: shipment.id,
    reference: shipment.reference,
    customerName: shipment.customerName,
    cargoType: shipment.cargoType,
    zone: shipment.zone,
    pallets: shipment.pallets,
    origin: { code: originHub.code, name: originHub.name },
    destination: { code: destinationHub.code, name: destinationHub.name },
    spoilageAt: shipment.spoilageAt,
    status: shipment.status,
    createdAt: shipment.createdAt,
    allocations: allocations
      .map(({ truckId, truck, pallets, source }) => ({ truckId, truckCode: truck.code, pallets, source }))
      .sort((a, b) => a.truckCode.localeCompare(b.truckCode)),
  };
}

export type ShipmentResponse = ReturnType<typeof serializeShipment>;
