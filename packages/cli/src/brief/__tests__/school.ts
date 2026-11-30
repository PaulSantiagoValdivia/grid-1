/** CMD-72: an invented school brief of twenty rooms, for the first layout of a big brief and the options sheet. */
/** Sixteen classrooms, two offices and two stores. */
export const SCHOOL = {
  rooms: [
    { use: 'classroom', count: 16, inside: [7.2, 8], level: 'must', source: 'given', quote: 'sixteen classrooms, 7.2 by 8 m' },
    { name: 'Head office', use: 'office', area: 14, level: 'should', source: 'given', quote: 'an office for the head, about 14 m²' },
    { name: 'Staff room', use: 'office', area: 30, level: 'should', source: 'given', quote: 'a staff room of about 30 m²' },
    { name: 'Store', use: 'storage', count: 2, area: 8, level: 'should', source: 'given', quote: 'two stores, 8 m² each' },
  ],
}
