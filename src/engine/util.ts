/** 계산표의 INT. 부동소수점 오차(7.9999…)로 경계에서 한 칸 줄어드는 것을 막는다. */
export function intFloor(x: number): number {
  return Math.floor(x + 1e-9)
}
