import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rawTermPath } from "../../scripts/catalog/merge-catalog";
import {
  fetchAndScrapeCourses,
  refreshCatalog,
} from "../../scripts/catalog/refresh-catalog";
import { validateCatalog } from "../../scripts/catalog/validate-catalog";

async function fixture(name: string) {
  return Bun.file(
    new URL(`../fixtures/scraping/${name}`, import.meta.url),
  ).text();
}

type CatalogRequest = { url: string; cookie: string | null };

async function catalogFetch(
  failingDepartment?: string,
  requests: CatalogRequest[] = [],
): Promise<typeof fetch> {
  const results = await fixture("catalog-results.html");
  const details = await fixture("catalog-course-details.html");

  return (async (input, init) => {
    const url = String(input);
    requests.push({ url, cookie: new Headers(init?.headers).get("cookie") });
    if (
      failingDepartment &&
      url.includes(`fos_fl=${encodeURIComponent(failingDepartment)}`)
    ) {
      return new Response("failure", { status: 500, statusText: "Failed" });
    }
    return new Response(url.includes("/results/") ? results : details);
  }) as typeof fetch;
}

describe("catalog refresh", () => {
  test("fetches results and detail descriptions", async () => {
    const courses = await fetchAndScrapeCourses(
      "20259",
      "C S",
      "U",
      await catalogFetch(),
      0,
    );

    expect(courses).toHaveLength(4);
    expect(courses[0].description.length).toBeGreaterThan(0);
    expect(courses.at(-1)?.status).toBe("CANCELLED");
  });

  test("fetches each course's description once, not once per section", async () => {
    const requests: CatalogRequest[] = [];
    const courses = await fetchAndScrapeCourses(
      "20259",
      "C S",
      "U",
      await catalogFetch(undefined, requests),
      0,
    );

    const detailRequests = requests.filter(
      ({ url }) => !url.includes("/results/"),
    );
    expect(detailRequests).toHaveLength(2);
    expect(courses[1].description).toEqual(courses[0].description);
  });

  test("reuses descriptions fetched earlier in the run", async () => {
    const requests: CatalogRequest[] = [];
    const descriptions = new Map<string, string[]>();
    const fetchImpl = await catalogFetch(undefined, requests);
    await fetchAndScrapeCourses(
      "20259",
      "C S",
      "U",
      fetchImpl,
      0,
      undefined,
      descriptions,
    );
    await fetchAndScrapeCourses(
      "20256",
      "C S",
      "U",
      fetchImpl,
      0,
      undefined,
      descriptions,
    );

    expect(
      requests.filter(({ url }) => !url.includes("/results/")),
    ).toHaveLength(2);
  });

  test("does not reuse an empty description for later sections", async () => {
    const rows = [11111, 22222, 33333]
      .map(
        (id) =>
          `<tr><td data-th="Unique">${id}</td><td data-th="Status">open</td></tr>`,
      )
      .join("");
    const results = `<table><tbody><tr><td class="course_header">C S 314 DATA STRUCTURES</td></tr>${rows}</tbody></table>`;
    const fetched: string[] = [];
    const fetchImpl = (async (input) => {
      const url = String(input);
      if (url.includes("/results/")) return new Response(results);
      fetched.push(url.split("/").at(-2)!);
      return new Response(
        url.includes("/22222/")
          ? '<div id="details"><p>Real description.</p></div>'
          : '<div id="details"></div>',
      );
    }) as typeof fetch;

    const courses = await fetchAndScrapeCourses(
      "20259",
      "C S",
      "U",
      fetchImpl,
      0,
    );

    expect(fetched).toEqual(["11111", "22222"]);
    expect(courses.map((course) => course.description)).toEqual([
      [],
      ["Real description."],
      ["Real description."],
    ]);
  });

  test("sends the session cookie with every request", async () => {
    const requests: CatalogRequest[] = [];
    await fetchAndScrapeCourses(
      "20259",
      "C S",
      "U",
      await catalogFetch(undefined, requests),
      0,
      "sessionid=test",
    );

    expect(requests.length).toBeGreaterThan(1);
    expect(requests.every(({ cookie }) => cookie === "sessionid=test")).toBe(
      true,
    );
  });

  test("follows next page links until there are none", async () => {
    const results = await fixture("catalog-results.html");
    const details = await fixture("catalog-course-details.html");
    const firstPage = results.replace(
      "<table",
      '<a id="next_nav_link" href="?fos_fl=C%20S&level=U&search_type_main=FIELD&next_unique=99999">Next page</a><table',
    );
    const urls: string[] = [];
    const fetchImpl = (async (input) => {
      const url = String(input);
      urls.push(url);
      if (!url.includes("/results/")) return new Response(details);
      return new Response(url.includes("next_unique") ? results : firstPage);
    }) as typeof fetch;

    const courses = await fetchAndScrapeCourses(
      "20259",
      "C S",
      "U",
      fetchImpl,
      0,
    );

    expect(urls.filter((url) => url.includes("/results/"))).toHaveLength(2);
    expect(courses).toHaveLength(8);
  });

  test("stops at once when UT redirects to the login page", async () => {
    const directory = await mkdtemp(join(tmpdir(), "dap-catalog-"));
    const outputPath = join(directory, "catalog.json");
    await writeFile(outputPath, "original");
    let requestCount = 0;
    const fetchImpl = (async () => {
      requestCount++;
      return new Response(null, {
        status: 302,
        headers: {
          location: "https://enterprise.login.utexas.edu/idp/profile/SAML2",
        },
      });
    }) as unknown as typeof fetch;

    try {
      await expect(
        refreshCatalog({
          newestTerm: "20259",
          departments: ["C S", "M"],
          outputPath,
          rawDirectory: directory,
          fetchImpl,
          descriptionDelayMs: 0,
        }),
      ).rejects.toThrow("Not logged in / session expired");
      expect(requestCount).toBe(1);
      expect(await readFile(outputPath, "utf8")).toBe("original");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test("does not treat a login page as a missing description", async () => {
    const results = await fixture("catalog-results.html");
    const fetchImpl = (async (input) =>
      new Response(
        String(input).includes("/results/")
          ? results
          : '<form action="/login"><input type="password"></form>',
      )) as typeof fetch;

    await expect(
      fetchAndScrapeCourses("20259", "C S", "U", fetchImpl, 0),
    ).rejects.toThrow("Not logged in / session expired");
  });

  test("scrapes three terms and merges them", async () => {
    const directory = await mkdtemp(join(tmpdir(), "dap-catalog-"));
    const outputPath = join(directory, "catalog.json");
    const requests: CatalogRequest[] = [];

    try {
      const courses = await refreshCatalog({
        newestTerm: "20259",
        departments: ["C S"],
        outputPath,
        rawDirectory: directory,
        fetchImpl: await catalogFetch(undefined, requests),
        descriptionDelayMs: 0,
      });
      const written: unknown = JSON.parse(await readFile(outputPath, "utf8"));

      validateCatalog(written);
      expect(written).toEqual(courses);
      expect(await Bun.file(`${outputPath}.tmp`).exists()).toBe(false);
      for (const term of ["20259", "20256", "20252"]) {
        expect(await Bun.file(rawTermPath(term, directory)).exists()).toBe(
          true,
        );
      }
      expect(courses.map((course) => course.id)).toEqual([
        "C S|105A|COMPUTER PROGRAMMING: LABORATORY",
        "C S|314H|DATA STRUCTURES: HONORS",
      ]);
      expect(courses[0].seasons).toEqual(["Spring", "Summer", "Fall"]);
      expect(
        requests.filter(({ url }) => !url.includes("/results/")),
      ).toHaveLength(2);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test("skips terms that already have a raw file when asked", async () => {
    const directory = await mkdtemp(join(tmpdir(), "dap-catalog-"));
    const outputPath = join(directory, "catalog.json");
    const requests: CatalogRequest[] = [];
    const fetchImpl = await catalogFetch(undefined, requests);

    try {
      await refreshCatalog({
        newestTerm: "20259",
        departments: ["C S"],
        outputPath,
        rawDirectory: directory,
        fetchImpl,
        descriptionDelayMs: 0,
      });
      await rm(rawTermPath("20252", directory));
      requests.length = 0;

      await refreshCatalog({
        newestTerm: "20259",
        departments: ["C S"],
        outputPath,
        rawDirectory: directory,
        fetchImpl,
        descriptionDelayMs: 0,
        skipExisting: true,
      });

      expect(requests.every(({ url }) => url.includes("/20252/"))).toBe(true);
      expect(
        requests.filter(({ url }) => !url.includes("/results/")),
      ).toHaveLength(0);
      expect(await Bun.file(rawTermPath("20252", directory)).exists()).toBe(
        true,
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test("does not replace output when a department fails", async () => {
    const directory = await mkdtemp(join(tmpdir(), "dap-catalog-"));
    const outputPath = join(directory, "catalog.json");
    await writeFile(outputPath, "original");

    try {
      await expect(
        refreshCatalog({
          newestTerm: "20259",
          departments: ["C S", "BAD"],
          outputPath,
          rawDirectory: directory,
          fetchImpl: await catalogFetch("BAD"),
          descriptionDelayMs: 0,
        }),
      ).rejects.toThrow("BAD/L");
      expect(await readFile(outputPath, "utf8")).toBe("original");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
