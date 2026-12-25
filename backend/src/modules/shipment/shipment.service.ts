import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { createPaginatedResponse } from '../../common/dto/pagination.dto';
import { isPostgresError, PG_UNIQUE_VIOLATION } from '../../common/utils/postgres-error.util';
import { runTransaction } from '../../common/utils/transaction.util';
import { AllocationSource } from '../../enums/allocation-source.enum';
import { AuditOutcome } from '../../enums/audit-outcome.enum';
import { ShipmentStatus } from '../../enums/shipment-status.enum';
import { TruckStatus } from '../../enums/truck-status.enum';
import { InvalidRequestException, ResourceConflictException, ResourceNotFoundException } from '../../exceptions';
import { AuditService } from '../audit/audit.service';
import { Hub } from '../hub/entities/hub.entity';
import { IdempotencyService } from '../idempotency/idempotency.service';
import { ChangePublisher } from '../socket/change-publisher.service';
import { TruckZoneRepository } from '../truck/truck-zone.repository';
import { Truck } from '../truck/entities/truck.entity';
import { allocatePallets, PalletAllocation } from './allocate-pallets';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { ShipmentQueryDto } from './dto/shipment-query.dto';
import { serializeShipment, ShipmentResponse } from './dto/shipment.serializer';
import { Allocation } from './entities/allocation.entity';
import { Shipment } from './entities/shipment.entity';
import { ShipmentRepository } from './shipment.repository';

interface Route {
  originHubId: string;
  destinationHubId: string;
}

@Injectable()
export class ShipmentService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly shipmentRepository: ShipmentRepository,
    private readonly truckZoneRepository: TruckZoneRepository,
    private readonly idempotencyService: IdempotencyService,
    private readonly auditService: AuditService,
    private readonly changePublisher: ChangePublisher,
  ) {}

  async findAll(query: ShipmentQueryDto) {
    const [shipments, total] = await this.shipmentRepository.findPage(query);
    return createPaginatedResponse(shipments.map(serializeShipment), total, query);
  }

  /** Books every pallet or none. The key claim, space, shipment and audit entry all commit together. */
  async book(idempotencyKey: string, dto: CreateShipmentDto): Promise<{ replayed: boolean; body: ShipmentResponse }> {
    try {
      const result = await runTransaction(this.dataSource, (manager) =>
        this.idempotencyService.execute(manager, idempotencyKey, dto, () => this.createShipment(manager, dto)),
      );
      if (!result.replayed) await this.changePublisher.publish('fleet', 'shipments');
      return result;
    } catch (error) {
      if (isPostgresError(error, PG_UNIQUE_VIOLATION, 'uq_shipments_reference')) throw this.alreadyBooked(dto.reference);
      throw error;
    }
  }

  private async createShipment(manager: EntityManager, dto: CreateShipmentDto): Promise<ShipmentResponse> {
    if (dto.spoilageAt <= Date.now()) throw new InvalidRequestException('Spoilage time must be in the future');
    if (await manager.existsBy(Shipment, { reference: dto.reference })) throw this.alreadyBooked(dto.reference);

    const route = await this.resolveRoute(manager, dto);
    const allocations = await this.reserveSpace(manager, route, dto);

    const { originHubCode, destinationHubCode, ...details } = dto;
    const shipment = await manager.save(manager.create(Shipment, { ...details, ...route, status: ShipmentStatus.BOOKED }));
    await manager.save(
      allocations.map((allocation) => manager.create(Allocation, { ...allocation, shipmentId: shipment.id, zone: dto.zone, source: AllocationSource.BOOKING })),
    );

    const response = serializeShipment(await this.shipmentRepository.findDetailed(shipment.id, manager));
    await this.auditService.record(
      {
        actor: dto.customerName,
        action: 'SHIPMENT_BOOKED',
        outcome: AuditOutcome.ACCEPTED,
        entityType: 'shipment',
        entityId: shipment.id,
        details: { reference: dto.reference, allocations: response.allocations },
      },
      manager,
    );
    return response;
  }

  private async reserveSpace(manager: EntityManager, route: Route, { zone, pallets, spoilageAt }: CreateShipmentDto): Promise<PalletAllocation[]> {
    const candidates = await manager.find(Truck, { select: { id: true }, where: { ...route, zones: { zone } } });
    const zones = await this.truckZoneRepository.lockZones(manager, { truckIds: candidates.map(({ id }) => id), zone });

    // Read trucks only after locking: one may have failed or been delayed while this booking waited.
    const trucks = await manager.findBy(Truck, { id: In(zones.map(({ truckId }) => truckId)), status: TruckStatus.ACTIVE });
    const usableIds = new Set(trucks.filter(({ etaAt }) => etaAt > Date.now() && etaAt <= spoilageAt).map(({ id }) => id));
    const space = zones.filter(({ truckId }) => usableIds.has(truckId)).map(({ truckId, capacity, booked }) => ({ truckId, free: capacity - booked }));

    const allocations = allocatePallets(pallets, space);
    if (!allocations) {
      const free = space.reduce((sum, truck) => sum + truck.free, 0);
      throw new ResourceConflictException(
        `Not enough ${zone.toLowerCase()} space on this route: ${pallets} pallets requested, ${free} free. Nothing was booked.`,
      );
    }
    for (const allocation of allocations) await this.truckZoneRepository.addBooked(manager, allocation.truckId, zone, allocation.pallets);
    return allocations;
  }

  private async resolveRoute(manager: EntityManager, { originHubCode, destinationHubCode }: CreateShipmentDto): Promise<Route> {
    const hubs = await manager.findBy(Hub, { code: In([originHubCode, destinationHubCode]) });
    const idOf = (code: string) => {
      const hub = hubs.find((candidate) => candidate.code === code);
      if (!hub) throw new ResourceNotFoundException(`Unknown hub: ${code}`);
      return hub.id;
    };
    return { originHubId: idOf(originHubCode), destinationHubId: idOf(destinationHubCode) };
  }

  private alreadyBooked(reference: string) {
    return new ResourceConflictException(`Shipment ${reference} is already booked`);
  }
}
