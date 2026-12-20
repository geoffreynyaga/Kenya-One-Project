import type { CSSProperties, InputHTMLAttributes } from "react";

/** A range input with the track filled up to its value. */
export function Slider({
  min,
  max,
  value,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & {
  min: number;
  max: number;
  value: number;
}) {
  const share = max > min ? (value - min) / (max - min) : 0;
  const style = {
    "--share": `${Math.min(1, Math.max(0, share)) * 100}%`,
  } as CSSProperties;
  return (
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      className="studio-slider"
      style={style}
      {...rest}
    />
  );
}
