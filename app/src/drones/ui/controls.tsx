import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

const BASE =
  "inline-flex items-center justify-center border px-[22px] py-3 font-mono text-meta font-medium uppercase tracking-label no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:border-rule-soft disabled:bg-rule-soft disabled:text-ink-faint";
const PRIMARY = `${BASE} border-accent bg-accent text-white hover:bg-accent-dark`;
const PLAIN = `${BASE} border-rule bg-transparent text-ink-label hover:border-ink hover:text-ink`;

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
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-accent-wash px-[18px] py-3 text-value leading-[1.5] text-accent-dark shadow-carried"
    >
      <span className="max-w-[80ch]">{children}</span>
      {actions ? <span className="flex gap-2">{actions}</span> : null}
    </div>
  );
}
