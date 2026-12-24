import mark from "../../../brand/ostrich-header.svg?inline";

export default function OstrichBrand({
  dark = false,
  markOnly = false,
}: {
  dark?: boolean;
  markOnly?: boolean;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className={dark ? "bg-panel" : "bg-[#16265e]"}
        style={{
          width: 34,
          height: 34,
          mask: `url("${mark}") center / contain no-repeat`,
        }}
      />
      {markOnly ? null : (
        <span className="text-[20px] font-semibold tracking-[-0.01em]">
          Ostrich
        </span>
      )}
    </>
  );
}
