export function renderComment(target: HTMLElement, raw: string): void {
  target.innerHTML = raw;
}

export function runExpression(expression: string): unknown {
  return eval(expression);
}
