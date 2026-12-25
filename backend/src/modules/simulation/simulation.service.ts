import { Injectable } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AddressInfo } from 'net';
import { API_PREFIX } from '../../constants/project.constant';
import { AuditOutcome } from '../../enums/audit-outcome.enum';
import { ResourceConflictException } from '../../exceptions';
import { DemoSeeder } from '../../seeder/demo.seeder';
import { ChangePublisher } from '../socket/change-publisher.service';
import { SimulationRepository } from './simulation.repository';

interface Check {
  label: string;
  passed: boolean;
}

interface Reply<T> {
  status: number;
  body: T;
  ms: number;
}

const HOUR_MS = 3_600_000;
const SURGE_ROUTE_SLOTS = 10;
const FAILING_TRUCK = 'TRK-201';
const CONTESTED_SHIPMENT = 'PHARMA-001';

/** Replays the client's four problems as real HTTP traffic against this API. */
@Injectable()
export class SimulationService {
  /** shortcut: held in memory, so it covers one API instance. Move it to Postgres before running several. */
  private running = false;

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly demoSeeder: DemoSeeder,
    private readonly simulationRepository: SimulationRepository,
    private readonly changePublisher: ChangePublisher,
  ) {}

  async reset(): Promise<void> {
    await this.exclusively(async () => undefined);
  }

  async surge(requests: number) {
    return await this.exclusively(async () => {
      const replies = await this.sendAtOnce(requests, (i) => this.book(`SURGE-${i}`, 1, `surge-${i}`));
      const expected = Math.min(requests, SURGE_ROUTE_SLOTS);
      const sold = await this.simulationRepository.countPallets('SURGE-%');
      return this.report(replies, [
        { label: `Exactly ${expected} of ${SURGE_ROUTE_SLOTS} free slots were sold`, passed: sold === expected },
        ...(await this.ledgerChecks()),
        { label: 'Every partner got a clear yes or no', passed: replies.every(({ status }) => status === 201 || status === 409) },
      ]);
    });
  }

  async retryStorm(copies: number) {
    return await this.exclusively(async () => {
      const pallets = 8;
      const body = this.bookingBody('RETRY-1', pallets);
      const replies = await this.sendAtOnce(copies, () => this.post<{ id: string }>('shipments', body, { 'Idempotency-Key': 'retry-storm' }));
      return this.report(replies, [
        { label: 'One shipment was created', passed: (await this.simulationRepository.countShipments('RETRY-1')) === 1 },
        { label: `Space was used once: ${pallets} pallets`, passed: (await this.simulationRepository.countPallets('RETRY-1')) === pallets },
        { label: 'Every retry got the same confirmation', passed: new Set(replies.map(({ body }) => body.id)).size === 1 },
        ...(await this.ledgerChecks()),
      ]);
    });
  }

  async alertStorm(alerts: number) {
    return await this.exclusively(async () => {
      const distinct = Math.ceil(alerts / 2);
      const replies = await this.sendAtOnce(alerts, (i) => this.breakDown(`storm-${i % distinct}`));
      const recoveryMs = await this.simulationRepository.getRecoveryMs();
      return this.report(replies, [
        { label: 'The whole flood became one incident', passed: (await this.simulationRepository.countIncidents()) === 1 },
        { label: `${distinct} different alerts were counted once each`, passed: (await this.simulationRepository.countAlerts()) === distinct },
        {
          label: recoveryMs === null ? 'Safe rescue plans were ready within a minute' : `Safe rescue plans were ready ${recoveryMs} ms after the first alert`,
          passed: recoveryMs !== null && recoveryMs < 60_000,
        },
        ...(await this.ledgerChecks()),
      ]);
    });
  }

  async dispatcherConflict(managers: number) {
    return await this.exclusively(async () => {
      const { incidentId } = (await this.breakDown('conflict-breakdown')).body;
      const { cases } = await this.get<{ cases: { id: string; version: number; shipment: { reference: string }; plans: { id: string }[] }[] }>(
        `incidents/${incidentId}`,
      );
      const contested = cases.find(({ shipment }) => shipment.reference === CONTESTED_SHIPMENT)!;

      const replies = await this.sendAtOnce(managers, (i) =>
        this.post<{ message?: string }>(`rescue-cases/${contested.id}/approve`, {
          planId: contested.plans[i % contested.plans.length].id,
          version: contested.version,
          actor: `Manager ${i + 1}`,
          reason: 'Simulated conflict',
        }),
      );
      const accepted = await this.simulationRepository.countAudits(contested.id, AuditOutcome.ACCEPTED);
      const refused = await this.simulationRepository.countAudits(contested.id, AuditOutcome.REFUSED);
      return this.report(replies, [
        { label: 'One manager won', passed: replies.filter(({ status }) => status === 200).length === 1 },
        { label: 'The cargo was moved once', passed: (await this.simulationRepository.countPallets(CONTESTED_SHIPMENT)) === 6 },
        { label: `The audit trail has 1 approval and ${managers - 1} refusals`, passed: accepted === 1 && refused === managers - 1 },
        ...(await this.ledgerChecks()),
      ]);
    });
  }

  private async exclusively<T>(scenario: () => Promise<T>): Promise<T> {
    if (this.running) throw new ResourceConflictException('A simulation is already running. Wait for it to finish.');
    this.running = true;
    try {
      await this.demoSeeder.reset();
      await this.changePublisher.publish('fleet', 'shipments', 'incidents');
      return await scenario();
    } finally {
      this.running = false;
    }
  }

  private async ledgerChecks(): Promise<Check[]> {
    return [
      { label: 'No truck is over capacity', passed: (await this.simulationRepository.countWrongZones()) === 0 },
      { label: 'No shipment is partly booked', passed: (await this.simulationRepository.countPartialShipments()) === 0 },
    ];
  }

  private async sendAtOnce<T>(count: number, send: (index: number) => Promise<Reply<T>>) {
    return await Promise.all(Array.from({ length: count }, (_, index) => send(index)));
  }

  private report(replies: Reply<unknown>[], checks: Check[]) {
    const times = replies.map(({ ms }) => ms).sort((a, b) => a - b);
    const percentile = (share: number) => Math.round(times[Math.ceil(times.length * share) - 1]);
    const statusCounts: Record<string, number> = {};
    for (const { status } of replies) statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    return { sent: replies.length, statusCounts, p50Ms: percentile(0.5), p95Ms: percentile(0.95), durationMs: Math.round(times[times.length - 1]), checks };
  }

  private book(reference: string, pallets: number, key: string) {
    return this.post<{ id: string }>('shipments', this.bookingBody(reference, pallets), { 'Idempotency-Key': key });
  }

  private bookingBody(reference: string, pallets: number) {
    return {
      reference,
      customerName: 'Simulated partner',
      cargoType: 'SEAFOOD',
      zone: 'FROZEN',
      pallets,
      originHubCode: 'DHK',
      destinationHubCode: 'SYL',
      spoilageAt: Date.now() + 10 * HOUR_MS,
    };
  }

  private breakDown(eventId: string) {
    return this.post<{ incidentId: string }>('alerts', { eventId, truckCode: FAILING_TRUCK, type: 'BREAKDOWN', recordedAt: Date.now() });
  }

  private async post<T>(path: string, body: object, headers: Record<string, string> = {}): Promise<Reply<T>> {
    const startedAt = performance.now();
    const response = await fetch(this.url(path), { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    const json = (await response.json()) as T;
    return { status: response.status, body: json, ms: performance.now() - startedAt };
  }

  private async get<T>(path: string): Promise<T> {
    return (await (await fetch(this.url(path))).json()) as T;
  }

  private url(path: string): string {
    const { port } = this.adapterHost.httpAdapter.getHttpServer().address() as AddressInfo;
    return `http://127.0.0.1:${port}/${API_PREFIX}/${path}`;
  }
}
