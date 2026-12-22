import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

const BASE =
  "inline-flex items-center justify-center rounded-md px-3 py-[7px] text-copy font-medium no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:bg-studio-fill disabled:text-ink-muted";
const PRIMARY = `${BASE} bg-ink text-white hover:bg-ink-body`;
const PLAIN = `${BASE} bg-studio-fill text-ink hover:bg-ink hover:text-white`;

export const SELECT =
  "max-w-full rounded-md bg-studio-fill px-2 py-1.5 text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink disabled:text-ink-muted";

export function Button({
  primary = false,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      type="button"
      className={`${primary ? PRIMARY : PLAIN} ${className}`}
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

/** A button-styled link to a file the server serves outside the app's routes. */
export function ButtonAnchor({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a className={PLAIN} href={href}>
      {children}
    </a>
  );
}

/** Something to settle, at the top of the panel, with its one action. */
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
    <div className="bg-accent-wash px-[18px] py-3.5 text-accent-dark">
      {children}
      {action ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          className="mt-2 block rounded-md bg-accent-dark px-3 py-[7px] font-medium text-white hover:bg-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}

/** Something the person has to act on, with the actions beside it. */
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
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-accent-wash px-[18px] py-3 text-copy text-accent-dark [&:not(aside>*)]:rounded-lg"
    >
      <span className="max-w-[80ch]">{children}</span>
      {actions ? <span className="flex gap-2">{actions}</span> : null}
    </div>
  );
}
