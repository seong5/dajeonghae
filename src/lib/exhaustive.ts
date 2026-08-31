/**
 * 컴파일 시 빠짐없음 검사. 런타임에는 아무것도 하지 않는다.
 *
 * 서버가 앱보다 먼저 바뀐다 — 마이그레이션은 즉시 반영되고 앱은 심사를 거친다.
 * 그래서 kind·status 로 분기하는 switch 에는 `default` 가 있어야 하고, 그 안에서
 * 이 함수를 부르면 **컴파일 시 빠짐없음 검사도 함께 지킬 수 있다.**
 *
 *   default: {
 *     assertNever(item.kind);   // 유니온이 늘면 여기서 tsc 가 잡는다
 *     return NEUTRAL;           // 런타임에는 모르는 값도 무난하게 그린다
 *   }
 *
 * **던지지 않는 것이 핵심이다.** 던지면 이 장치가 막으려던 크래시를 그대로 다시 만든다.
 */
export function assertNever(value: never): void {
  void value;
}
