import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

const BASE =
  "inline-flex min-h-[34px] items-center justify-center rounded-md px-3.5 py-1.5 text-copy font-medium no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:bg-studio-fill disabled:text-ink-muted";
const PRIMARY = `${BASE} bg-ink text-white hover:bg-ink-body active:bg-ink`;
const GO = `${BASE} bg-attention text-ink hover:bg-attention-hover active:bg-attention`;
const PLAIN = `${BASE} bg-studio-fill text-ink hover:bg-studio-rule active:bg-studio-fill`;

export const SELECT =
  "min-h-[34px] max-w-full rounded-md bg-studio-fill px-2.5 py-1.5 text-ink hover:bg-studio-rule focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink disabled:text-ink-muted";

/** A number on a dashed line, washed yellow while it waits and red when wrong. */
export const VALUE_INPUT =
  "min-h-[32px] w-[84px] border-b border-dashed border-ink-muted bg-transparent py-1 text-right text-copy font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ink-muted read-only:border-transparent focus-visible:border-solid focus-visible:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink data-[waiting=true]:border-attention-line data-[waiting=true]:bg-attention-wash data-[waiting=true]:px-2 aria-[invalid=true]:border-accent aria-[invalid=true]:bg-accent-wash aria-[invalid=true]:px-2";

export function Button({
  primary = false,
  go = false,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  primary?: boolean;
  /** The one pending action. At most one on a screen. */
  go?: boolean;
}) {
  const plainOrInk = primary ? PRIMARY : PLAIN;
  return (
    <button
      type="button"
      className={`${go ? GO : plainOrInk} ${className}`}
      {...rest}
    />
  );
}

export function ButtonLink({
  to,
  primary = false,
  children,
}: {
  to: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Link className={primary ? PRIMARY : PLAIN} to={to}>
      {children}
    </Link>
  );
}

/** Something waiting on the person, at the top of the panel, with its action. */
export function Todo({
  children,
  action,
  onAction,
  disabled = false,
}: {
  children: ReactNode;
  action?: string;
  onAction?: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="bg-attention-wash px-5 py-4 text-ink">
      {children}
      {action ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          className={`${PRIMARY} mt-3`}
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}

/** A limit passed or a failure, with what to do about it. */
export function Notice({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-accent-wash px-5 py-3.5 text-copy text-accent-dark [&:not(aside>*)]:rounded-lg"
    >
      <span className="max-w-[80ch]">{children}</span>
      {actions ? <span className="flex gap-2">{actions}</span> : null}
    </div>
  );
}
