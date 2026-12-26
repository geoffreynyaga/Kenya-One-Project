import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { readModelBytes } from "./helpers";

it("ships the reviewed scalar export of NeuralFoil 0.4.3 small", () => {
  const bytes = new Uint8Array(readModelBytes());
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(
    "8d37566919c5cd892d14dbf99ca2a24edbe35a177a00bb1cdc9df3aeeb230a27"
  );
});
