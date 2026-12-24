import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { createStudy } from "../model/study";
import { StudyList } from "../screens/StudyList";
import { setStudyStore } from "../storage/studyStore";
import { memoryStudyStore } from "./memoryStudyStore";

afterEach(() => setStudyStore(null));

test("deletes a drone study from the studies list after confirmation", async () => {
  const user = userEvent.setup();
  const study = createStudy("Clinic run");
  const memory = memoryStudyStore([study]);
  setStudyStore(memory.store);

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={["/drones"]}>
        <StudyList />
      </MemoryRouter>
    </QueryClientProvider>
  );

  expect(await screen.findByRole("link", { name: "Clinic run" })).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Delete Clinic run" }));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("link", { name: "Clinic run" })).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Delete Clinic run" }));
  await user.click(
    screen.getByRole("button", { name: "Confirm delete Clinic run" })
  );

  expect(
    screen.queryByRole("link", { name: "Clinic run" })
  ).not.toBeInTheDocument();
  expect(memory.rows.size).toBe(0);
  expect(screen.getByText(/No drone studies yet/)).toBeVisible();
});
