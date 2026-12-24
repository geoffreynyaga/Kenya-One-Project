import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router-dom";

import { resolveRouteMetadata } from "./metadata";
import { RouteMetadata } from "./RouteMetadata";

describe("resolveRouteMetadata", () => {
  const origin = "https://ostrich.aero";

  test("marks public entry routes as indexable with self canonicals", () => {
    expect(resolveRouteMetadata("/", origin)).toMatchObject({
      title: "Aircraft Design for General Aviation and Drones | Ostrich",
      description: expect.stringMatching(/general aviation.*MDO.*AI-assisted aircraft design/i),
      canonical: "https://ostrich.aero/",
      robots: "index, follow",
    });

    expect(resolveRouteMetadata("/drones", origin)).toMatchObject({
      title: "Drone Design Studies — Fixed-Wing & VTOL UAV Sizing — Ostrich",
      canonical: "https://ostrich.aero/drones",
      robots: "index, follow",
    });

    expect(resolveRouteMetadata("/projects/create/", origin)).toMatchObject({
      title: "Create Aircraft Project — Ostrich",
      canonical: "https://ostrich.aero/projects/create",
      robots: "index, follow",
    });

    expect(resolveRouteMetadata("/drones/create", origin)).toMatchObject({
      title: "Create Drone Study — Ostrich",
      canonical: "https://ostrich.aero/drones/create",
      robots: "index, follow",
    });

    expect(resolveRouteMetadata("/gallery", origin)).toMatchObject({
      title: "3D Aircraft and Drone Design Gallery — Ostrich",
      canonical: "https://ostrich.aero/gallery",
      robots: "index, follow",
    });
  });

  test("sets sheet and drone step titles and marks browser-local IDs noindex", () => {
    expect(resolveRouteMetadata("/projects/kestrel/sref", origin)).toMatchObject(
      {
        title: "Wing Area & Power Sizing — Ostrich",
        description: expect.stringMatching(
          /general aviation.*MDO.*AI-assisted aircraft design/i
        ),
        canonical: "https://ostrich.aero/",
        robots: "noindex, follow",
      }
    );

    expect(
      resolveRouteMetadata("/projects/kestrel/performance/cruise", origin)
    ).toMatchObject({
      title: "Cruise Performance — Ostrich",
      robots: "noindex, follow",
    });

    expect(resolveRouteMetadata("/drones/study-1/sizing", origin)).toMatchObject(
      {
        title: "Sizing — Drone Study — Ostrich",
        canonical: "https://ostrich.aero/drones",
        robots: "noindex, follow",
      }
    );
  });

  test("marks unknown paths noindex, nofollow with no canonical", () => {
    expect(resolveRouteMetadata("/does-not-exist", origin)).toMatchObject({
      title: "Page Not Found — Ostrich",
      canonical: null,
      robots: "noindex, nofollow",
    });
  });
});

describe("RouteMetadata", () => {
  afterEach(() => {
    document.title = "";
    document.head.innerHTML = "";
  });

  test("updates document head tags for public routes and removes canonical on 404", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/drones"]}>
        <RouteMetadata />
        <Link to="/missing-page">Missing</Link>
      </MemoryRouter>
    );

    expect(document.title).toBe(
      "Drone Design Studies — Fixed-Wing & VTOL UAV Sizing — Ostrich"
    );
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content")
    ).toBe("index, follow");
    expect(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href")
    ).toBe("https://ostrich.geoffreynyaga.com/drones");

    await user.click(screen.getByRole("link", { name: "Missing" }));

    expect(document.title).toBe("Page Not Found — Ostrich");
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content")
    ).toBe("noindex, nofollow");
    expect(
      document.head.querySelector('link[rel="canonical"]')
    ).not.toBeInTheDocument();
  });
});
