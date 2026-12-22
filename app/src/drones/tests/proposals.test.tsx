import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { toggleLock, writeChoices } from "../model/fields";
import { briefOf, reviewProposal } from "../model/proposals";
import { saveRevision } from "../model/revisions";
import type { Draft } from "../model/study";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const CHOICES = { ...FLYING_WING, mount: "belly", "weight.mass": "60" };
const { draft } = testStudy(CHOICES);

const packet = async (
  from: Draft,
  changes: Record<string, unknown>,
  extra: object = {}
) =>
  JSON.stringify({
    ...(await briefOf(from)).reply,
    reason: "Lighter wing",
    changes,
    ...extra,
  });

const problemsOf = async (from: Draft, text: string) => {
  const review = await reviewProposal(from, text);
  return review.status === "refused" ? review.problems.join("\n") : null;
};

test("an accepted proposal equals the same entries typed by hand", async () => {
  const review = await reviewProposal(
    draft,
    await packet(draft, {
      span: { value: 4.2, unit: "m" },
      tipChord: { value: "0.3", unit: "m" },
    })
  );
  expect(review).toMatchObject({
    status: "ok",
    reason: "Lighter wing",
    next: writeChoices(draft, { span: "4.2", tipChord: "0.3" }),
  });
});

test("a proposal for choices that have since changed is refused", async () => {
  const text = await packet(draft, { span: { value: 4.2, unit: "m" } });
  const changed = writeChoices(draft, { payloadMass: "1" });
  expect(await problemsOf(changed, text)).toMatch(/has changed since/);
});

test("keeping a revision does not outdate a proposal", async () => {
  const text = await packet(draft, { span: { value: 4.2, unit: "m" } });
  const kept = (await saveRevision(draft))({ ...testStudy(CHOICES), draft });
  expect(kept.draft.parent).not.toBeNull();
  expect((await reviewProposal(kept.draft, text)).status).toBe("ok");
});

test("one unusable entry refuses the whole proposal", async () => {
  const good = { tipChord: { value: 0.3, unit: "m" } };
  const refusal = async (from: Draft, changes: Record<string, unknown>) =>
    problemsOf(from, await packet(from, { ...good, ...changes }));

  expect(
    await refusal(toggleLock(draft, "span"), {
      span: { value: 4.2, unit: "m" },
    })
  ).toBe("Span: Locked.");
  expect(await refusal(draft, { span: { value: 420, unit: "cm" } })).toMatch(
    /Give this in m, not "cm"/
  );
  expect(await refusal(draft, { span: { value: -1, unit: "m" } })).toMatch(
    /^Span: /
  );
  expect(await refusal(draft, { span: { value: " ", unit: "m" } })).toBe(
    "Span: Enter a value."
  );
  expect(await refusal(draft, { wings: { value: 3 } })).toMatch(
    /no such entry/
  );
  expect(await refusal(draft, { layout: { value: "spaceship" } })).toMatch(
    /Choose one/
  );
});

test("text that is not a proposal is refused", async () => {
  expect(await problemsOf(draft, "Make the wing longer")).toMatch(
    /not a proposal/
  );
  expect(
    await problemsOf(draft, await packet(draft, {}, { command: "run" }))
  ).not.toBeNull();
  expect(
    await problemsOf(draft, await packet(draft, {}, { version: 2 }))
  ).not.toBeNull();
  expect(await problemsOf(draft, await packet(draft, {}))).toBe(
    "This changes nothing."
  );
});

test("a brief names no study and marks locks", async () => {
  const study = testStudy(CHOICES);
  const brief = await briefOf(toggleLock(study.draft, "span"));
  const text = JSON.stringify(brief);
  expect(text).not.toContain(study.name);
  expect(text).not.toContain(study.id);
  expect(brief.entries.find(({ id }) => id === "span")).toMatchObject({
    locked: true,
    unit: "m",
    value: "4",
  });
});

test("a reply is reviewed before it changes the study", async () => {
  const user = userEvent.setup();
  const study = testStudy(CHOICES);
  const { rows } = renderDrones("/proposals", study);
  fireEvent.change(await screen.findByRole("textbox", { name: "Reply" }), {
    target: {
      value: await packet(study.draft, { span: { value: 4.2, unit: "m" } }),
    },
  });
  expect(await screen.findByText("4.2 m")).toBeVisible();
  expect(rows.get(study.id)?.draft.choices.span).toBe("4");
  await user.click(screen.getByRole("button", { name: "Accept changes" }));
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices.span).toBe("4.2")
  );
  await user.click(screen.getByRole("button", { name: "Undo" }));
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices.span).toBe("4")
  );
});
