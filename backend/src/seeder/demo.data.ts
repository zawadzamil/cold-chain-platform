import { CargoType } from '../enums/cargo-type.enum';
import { TemperatureZone } from '../enums/temperature-zone.enum';

const { FROZEN, CHILLED } = TemperatureZone;

export const DEMO_HUBS = [
  { code: 'DHK', name: 'Dhaka', lat: 23.81, lng: 90.41 },
  { code: 'CTG', name: 'Chattogram', lat: 22.36, lng: 91.78 },
  { code: 'SYL', name: 'Sylhet', lat: 24.89, lng: 91.87 },
  { code: 'KHL', name: 'Khulna', lat: 22.85, lng: 89.54 },
];

interface DemoTruck {
  code: string;
  route: [string, string];
  lat: number;
  lng: number;
  reliability: number;
  zones: Partial<Record<TemperatureZone, number>>;
}

export const DEMO_TRUCKS: DemoTruck[] = [
  // Surge route: 6 + 4 frozen slots, the split from the client brief.
  { code: 'TRK-101', route: ['DHK', 'SYL'], lat: 23.98, lng: 90.72, reliability: 0.97, zones: { [FROZEN]: 6 } },
  { code: 'TRK-102', route: ['DHK', 'SYL'], lat: 23.9, lng: 90.6, reliability: 0.94, zones: { [FROZEN]: 4 } },
  // Rescue route: TRK-201 carries the cargo, 202 to 206 are close enough to help, 207 is not.
  { code: 'TRK-201', route: ['DHK', 'CTG'], lat: 23.46, lng: 91.18, reliability: 0.88, zones: { [CHILLED]: 8, [FROZEN]: 6 } },
  { code: 'TRK-202', route: ['DHK', 'CTG'], lat: 23.52, lng: 91.02, reliability: 0.96, zones: { [CHILLED]: 8 } },
  { code: 'TRK-203', route: ['DHK', 'CTG'], lat: 23.4, lng: 91.24, reliability: 0.93, zones: { [CHILLED]: 4 } },
  { code: 'TRK-204', route: ['DHK', 'CTG'], lat: 23.35, lng: 91.3, reliability: 0.91, zones: { [CHILLED]: 4 } },
  { code: 'TRK-205', route: ['DHK', 'CTG'], lat: 23.55, lng: 90.95, reliability: 0.95, zones: { [FROZEN]: 6 } },
  { code: 'TRK-206', route: ['DHK', 'CTG'], lat: 23.42, lng: 91.2, reliability: 0.9, zones: { [FROZEN]: 4 } },
  { code: 'TRK-207', route: ['DHK', 'CTG'], lat: 24.95, lng: 90.2, reliability: 0.99, zones: { [CHILLED]: 10 } },
  { code: 'TRK-301', route: ['KHL', 'DHK'], lat: 23.1, lng: 89.7, reliability: 0.95, zones: { [CHILLED]: 10, [FROZEN]: 10 } },
];

export const DEMO_SHIPMENTS = [
  { reference: 'PHARMA-001', customerName: 'MediCore Distribution', cargoType: CargoType.PHARMA, zone: CHILLED, pallets: 6, truckCode: 'TRK-201' },
  { reference: 'SEAFOOD-001', customerName: 'Bay Fresh Exports', cargoType: CargoType.SEAFOOD, zone: FROZEN, pallets: 4, truckCode: 'TRK-201' },
];
