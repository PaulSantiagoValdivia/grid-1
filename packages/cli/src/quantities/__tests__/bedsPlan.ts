/** ARE-83: a plan of two bedrooms and a bay of two zones, for the bed count's tests. */
const wall = (id: string, start: number[], end: number[], kind = 'exterior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })

/** A 12 × 4 m box: rooms a and b (bedrooms, 4 × 4 each) and c (4 × 4), split at x = 10 into two zones. */
export function bedsPlan(items: unknown[], uses: { c?: string; zones?: string } = {}): unknown {
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s1', [0, 0], [4, 0]),
      wall('s2', [4, 0], [8, 0]),
      wall('s3a', [8, 0], [10, 0]),
      wall('s3b', [10, 0], [12, 0]),
      wall('e', [12, 0], [12, 4]),
      wall('n3a', [12, 4], [10, 4]),
      wall('n3b', [10, 4], [8, 4]),
      wall('n2', [8, 4], [4, 4]),
      wall('n1', [4, 4], [0, 4]),
      wall('w', [0, 4], [0, 0]),
      wall('m1', [4, 0], [4, 4], 'interior'),
      wall('m2', [8, 0], [8, 4], 'interior'),
      { id: 'cz', start: [10, 0], end: [10, 4], thickness: 0, height: 2.7, kind: 'interior', virtual: true },
    ],
    rooms: [
      { id: 'a', name: 'Room A', use: 'bedroom', boundary: ['s1', 'm1', 'n1', 'w'] },
      { id: 'b', name: 'Room B', use: 'bedroom', boundary: ['s2', 'm2', 'n2', 'm1'] },
      { id: 'c', name: 'Bay', use: uses.c ?? 'living', boundary: ['s3a', 's3b', 'e', 'n3a', 'n3b', 'm2'] },
      { id: 'c1', name: 'Bay 1', use: uses.zones ?? 'living', partOf: 'c', boundary: ['s3a', 'cz', 'n3b', 'm2'] },
      { id: 'c2', name: 'Bay 2', use: uses.zones ?? 'living', partOf: 'c', boundary: ['s3b', 'e', 'n3a', 'cz'] },
    ],
    openings: [
      { id: 'd1', wall: 'm1', type: 'door', offset: 1, width: 0.9, height: 2.1 },
      { id: 'd2', wall: 'm2', type: 'door', offset: 1, width: 0.9, height: 2.1 },
    ],
    items,
  }
}

export const bed = (id: string, x: number, y: number) => ({ id, kind: 'bed', at: [x, y], size: [1, 2], height: 0.5 })
