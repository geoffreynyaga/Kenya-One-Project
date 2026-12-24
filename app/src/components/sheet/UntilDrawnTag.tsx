import { untilDrawn } from "../../domain/untilDrawn";

/**
 * Marks a computed length that a drawing will replace, so it is never read as
 * a measured one. It asks for nothing now.
 */
export function UntilDrawnTag({ quantity }: { quantity: string }) {
  if (!untilDrawn(quantity)) return null;

  return (
    <span className="block text-small font-normal text-ink-muted">
      Until drawn
    </span>
  );
}
