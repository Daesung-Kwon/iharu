export const ARCH_PAN_MIN_DX = 8;

export function shouldClaimArchPan(dx: number, dy: number): boolean {
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  return absDx >= ARCH_PAN_MIN_DX && absDx > absDy;
}
