import { allocatePallets } from './allocate-pallets';

describe('allocatePallets', () => {
  const trucks = [
    { truckId: 'a', free: 6 },
    { truckId: 'b', free: 4 },
  ];

  it('uses the fullest single truck that still fits, to keep cargo together', () => {
    expect(allocatePallets(4, trucks)).toEqual([{ truckId: 'b', pallets: 4 }]);
    expect(allocatePallets(5, trucks)).toEqual([{ truckId: 'a', pallets: 5 }]);
  });

  it('splits across trucks, largest first, when none fits alone', () => {
    expect(allocatePallets(10, trucks)).toEqual([
      { truckId: 'a', pallets: 6 },
      { truckId: 'b', pallets: 4 },
    ]);
  });

  it('refuses rather than allocating part of a shipment', () => {
    expect(allocatePallets(11, trucks)).toBeNull();
    expect(allocatePallets(1, [])).toBeNull();
  });

  it('skips full trucks and breaks ties by truck id', () => {
    expect(
      allocatePallets(8, [
        { truckId: 'c', free: 5 },
        { truckId: 'x', free: 0 },
        { truckId: 'a', free: 5 },
      ]),
    ).toEqual([
      { truckId: 'a', pallets: 5 },
      { truckId: 'c', pallets: 3 },
    ]);
  });
});
