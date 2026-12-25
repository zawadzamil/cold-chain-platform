export interface TruckSpace {
  truckId: string;
  free: number;
}

export interface PalletAllocation {
  truckId: string;
  pallets: number;
}

/** All or nothing: one truck when possible, otherwise the fewest trucks. Returns null when the cargo does not fit. */
export function allocatePallets(pallets: number, trucks: TruckSpace[]): PalletAllocation[] | null {
  const largestFirst = trucks.filter(({ free }) => free > 0).sort((a, b) => b.free - a.free || a.truckId.localeCompare(b.truckId));
  const tightestFit = largestFirst.findLast(({ free }) => free >= pallets);
  if (tightestFit) return [{ truckId: tightestFit.truckId, pallets }];

  const allocations: PalletAllocation[] = [];
  let remaining = pallets;
  for (const { truckId, free } of largestFirst) {
    if (remaining === 0) break;
    const taken = Math.min(free, remaining);
    allocations.push({ truckId, pallets: taken });
    remaining -= taken;
  }
  return remaining === 0 ? allocations : null;
}
