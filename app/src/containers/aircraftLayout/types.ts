export type Finish = "aluminium" | "carbon";
export type CameraView = "orbit" | "top" | "side" | "front" | "cabin";
export type Skin = "solid" | "transparent" | "open";
export interface View {
  camera: CameraView;
  skin: Skin;
  dimensions: boolean;
  discs: boolean;
  fit: number; // increment to reframe
}
export interface Field {
  id: string;
  label: string;
  unit: string;
  value: string;
  hint: string;
  error?: string;
  /** A starting value that is drawn but still waits to be confirmed. */
  estimate?: boolean;
  /** Source of the starting value. */
  cite?: string;
  /** Drops the typed value and goes back to the starting one. */
  restore?: () => void;
  set: (raw: string) => void;
}
export interface Section {
  id: string;
  label: string;
  ready: boolean;
  missing: { path: string; label: string }[]; // project-relative stage links
  facts: { label: string; value: string; hint?: string }[];
  notes: string[];
  fields: Field[];
  actions?: { label: string; run: () => void }[];
}
export interface Layout {
  sections: Section[];
  finish: Finish | null;
  setFinish: (value: Finish) => void;
  warnings: string[];
  scene: SceneData;
}
export interface ViewportProps {
  scene: SceneData;
  view: View;
  selected: string | null;
  onMove?: (id: string, dx: number, dy: number) => void;
  onSelect: (id: string | null) => void;
}
import type { SceneData } from "./model";
