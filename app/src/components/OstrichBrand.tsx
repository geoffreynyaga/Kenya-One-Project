import mark from "../../../brand/ostrich-header.svg?inline";

export default function OstrichBrand({
  dark = false,
  markOnly = false,
  compact = false,
}: {
  dark?: boolean;
  markOnly?: boolean;
  compact?: boolean;
}) {
  const size = compact ? 28 : 34;
  return (
    <>
      <span
        aria-hidden="true"
        className={dark ? "bg-panel" : "bg-[#16265e]"}
        style={{
          width: size,
          height: size,
          mask: `url("${mark}") center / contain no-repeat`,
        }}
      />
      {markOnly ? null : (
        <span
          className={`${compact ? "text-[17px]" : "text-[20px]"} font-semibold tracking-[-0.01em]`}
        >
          Ostrich
        </span>
      )}
    </>
  );
}
