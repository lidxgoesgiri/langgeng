import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("langgeng-locale", "en"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("See who will leave");
});

test("switching languages at the footer keeps every section visible in both directions", async ({ page }) => {
  const progress = page.getByTestId("scroll-progress");
  const fraction = () => progress.evaluate((e) => e.getBoundingClientRect().width / innerWidth);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(fraction).toBeGreaterThan(0.98);
  for (const [button, lang, heading] of [
    ["Bahasa Indonesia", "id", "Temukan penurunan"],
    ["English", "en", "Find the drop"],
  ]) {
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("main h3").first()).toHaveText(heading);
    const sections = page.locator("main li, #upload, main h3");
    await expect(sections).toHaveCount(7);
    expect(await sections.evaluateAll((nodes) => nodes.every((el) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        if (Number(getComputedStyle(node).opacity) < 0.9) return false;
      }
      return el.getBoundingClientRect().height > 0;
    }))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
  await expect.poll(fraction).toBeCloseTo(0.5, 1);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(fraction).toBeLessThan(0.02);
});

test("the rotating title keeps the demo link in place", async ({ page }) => {
  const phrase = page.getByTestId("typed-phrase");
  const top = () => page.locator('main a[href="/lab?dataset=umkm"]').first().evaluate(el => el.getBoundingClientRect().top);
  await expect(phrase).toHaveText("Find out when.");
  const start = await top();
  await expect(phrase).not.toHaveText("Find out when.");
  await expect(phrase).toHaveText("Estimate the loss.", { timeout: 8000 });
  expect(await top()).toBeCloseTo(start, 0);
});

test("explore the coffee case, change a scenario and return from the footer", async ({ page }) => {
  await page.locator('a[href="#cohorts"]').click();
  const matrix = page.locator("#cohorts");
  await matrix.getByRole("button", {name: /Apr 2026/}).click();
  await expect(matrix.locator("[aria-live]")).toContainText("Apr 2026");
  await page.getByRole("button", {name: "95%", exact: true}).click();
  await expect(page.locator("#accuracy")).toContainText("16 / 18");
  const offers = page.getByTestId("offers");
  const before = await offers.innerText();
  await page.locator("#experiment input").press("ArrowRight");
  await expect(offers).not.toHaveText(before);
  await page.locator("summary").first().click();
  await expect(page.locator("details").first()).toHaveAttribute("open", "");
  await page.locator("footer").getByRole("link", {name: "Back to top"}).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
});
