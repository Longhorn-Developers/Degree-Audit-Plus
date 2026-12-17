import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { CourseCatalogScraper } from "../../features/catalog/scraping/catalog-parser";

function scrapeCreditHours(number: string) {
  const { document } = new JSDOM(`<table><tbody>
    <tr><td class="course_header">C S ${number} TEST COURSE</td></tr>
    <tr>
      <td data-th="Unique">12345</td>
      <td data-th="Status">open</td>
    </tr>
  </tbody></table>`).window;
  const rows = Array.from(document.querySelectorAll("tr"));
  return new CourseCatalogScraper(document).scrape(rows)[0]?.course
    ?.creditHours;
}

describe("catalog parser credit hours", () => {
  test.each([
    ["314", 3],
    ["w204", 2],
    ["f422C", 4],
    ["s804", 8],
    ["n110A", 0.5],
    ["f316X", 1],
    ["679HB", 3],
    ["068", 0],
    ["001F", 0],
    ["w001A", 0],
  ])("%s is %d hours", (number, hours) => {
    expect(scrapeCreditHours(number)).toBe(hours);
  });
});
