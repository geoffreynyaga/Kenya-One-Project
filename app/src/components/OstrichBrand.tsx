import mark from "../../../brand/ostrich-header.svg?inline";

export default function OstrichBrand({ dark = false }: { dark?: boolean }) {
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
      <span className="font-mono text-meta font-medium tracking-[.2em]">
        OSTRICH
      </span>
    </>
  );
}
