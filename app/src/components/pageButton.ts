const BASE =
  "inline-flex min-h-[44px] items-center justify-center rounded-lg px-5 text-[16px] font-semibold no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:bg-studio-trough disabled:text-ink-muted";

const COMPACT_BASE =
  "inline-flex min-h-[36px] items-center justify-center rounded-lg px-3.5 text-[14px] font-medium no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:bg-studio-trough disabled:text-ink-muted";

/** Buttons and button-styled links on pages outside the workspaces. */
export const PAGE_BUTTON = {
  /** The one pending action. At most one on a screen. */
  go: `${BASE} bg-attention text-ink hover:bg-attention-hover active:bg-attention`,
  ink: `${BASE} bg-ink text-white hover:bg-ink-body active:bg-ink`,
  quiet: `${BASE} bg-studio-trough text-ink hover:bg-studio-rule active:bg-studio-trough`,
};

/** Smaller page buttons for dense index pages such as Projects. */
export const COMPACT_BUTTON = {
  ink: `${COMPACT_BASE} bg-ink text-white hover:bg-ink-body active:bg-ink`,
  quiet: `${COMPACT_BASE} bg-studio-trough text-ink hover:bg-studio-rule active:bg-studio-trough`,
};

export const PAGE_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
