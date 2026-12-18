/**
 * Today list order on a landscape tablet: what is still to do comes first
 * (time order kept), finished items follow. Pure and stable.
 */
export function remainingFirst<T extends { status: string }>(items: readonly T[]): T[] {
  return [
    ...items.filter(item => item.status !== 'completed'),
    ...items.filter(item => item.status === 'completed'),
  ];
}
