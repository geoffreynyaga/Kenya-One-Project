import glyph from "../../../brand/ostrich-glyph.svg?inline";

export default function OstrichBrand({ dark = false }: { dark?: boolean }) {
  return (
    <>
      <img
        src={glyph}
        alt=""
        width={24}
        height={24}
        className={dark ? "invert" : undefined}
      />
      <span className="font-mono text-meta font-medium tracking-[.2em]">
        OSTRICH
      </span>
    </>
  );
}
