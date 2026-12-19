import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("langgeng-locale", "en"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("See when customers leave");
});

for (const lang of ["en", "id"]) {
  test(`landing links focus the requested lab panel and carry the offer (${lang})`, async ({ page }) => {
    for (const [link, target] of [
      [".hero-card a", "simulator"],
      ["#cohorts .tour-link", "heatmap"],
      ["#experiment .tour-link", "simulator"],
    ] as const) {
      if (lang === "id") await page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).click();
      if (link.startsWith("#experiment")) await page.locator("#experiment input").press("ArrowRight");
      await page.locator(link).click();
      const panel = page.locator("#" + target);
      await expect(panel).toBeFocused();
      await expect(panel.getByRole("heading").first()).toBeInViewport();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      if (link.startsWith("#experiment")) {
        const decimal = lang === "id" ? "," : ".";
        await expect(panel.getByTestId("target-basis")).toContainText(`4${decimal}48%`);
        await expect(panel.getByTestId("target-basis")).toContainText(`39${decimal}9%`);
        const evidence = page.locator("#forecast").getByTestId("forecast-evidence");
        for (const value of ["5.48%", "7.51%", "8.84%", "67%", "89%"]) {
          await expect(evidence).toContainText(value.replace(".", decimal));
        }
        const slider = panel.getByRole("slider").first();
        await expect(slider).toHaveAttribute("aria-valuenow", "-25");
        await slider.press("ArrowRight");
        await expect(slider).toHaveAttribute("aria-valuenow", "-24");
      } else {
        await page.goto("/");
        await expect(page.locator(".hero-card")).toBeVisible();
      }
    }
  });
}

test("baseline context follows the selected demo and rejects an invalid offer", async ({ page }) => {
  await page.goto("/lab?dataset=umkm&reduction=75#simulator");
  const panel = page.locator("#simulator");
  await expect(panel.getByRole("slider").first()).toHaveAttribute("aria-valuenow", "-20");
  await expect(panel).toContainText("Other operating costs are excluded");
  await page.goto("/lab?dataset=komunitas#simulator");
  await expect(panel.getByTestId("target-basis")).toContainText("pooled data");
  await expect(panel.getByTestId("target-basis")).toContainText("29.66%");
  await page.goto("/lab?dataset=saas#simulator");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("target-basis")).toHaveCount(0);
  await expect(page.getByTestId("forecast-evidence")).toContainText("0.78%");
});

test("compare the two community offers under a fixed budget", async ({ page }) => {
  await page.goto("/lab?dataset=komunitas#simulator");
  const panel = page.locator("#simulator");
  const cost = panel.getByText("Total program cost", { exact: true }).locator("..");
  await expect(cost).toContainText("9.7M");
  await panel.getByText("Month 2 only", { exact: true }).click();
  await expect(cost).toContainText("749K");
  await expect(panel.getByTestId("all-comparison")).toContainText("27.4M");
  await expect(panel).toContainText("10.0M");
  await expect(panel).toContainText("1,331%");
  await expect(page.getByTestId("forecast-evidence")).toContainText("50%");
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

test("heading words follow scroll in both directions", async ({ page }) => {
  await expect(page.locator("h1 .scrub-word").last()).toHaveCSS("opacity", "1");
  const title = page.locator("#plans h2");
  const place = (fraction: number) => title.evaluate((el, f) => {
    scrollBy({ top: el.getBoundingClientRect().top - f * innerHeight, behavior: "instant" });
  }, fraction);
  const opacity = () => title.locator(".scrub-word").evaluateAll(words =>
    words.map(word => Number(getComputedStyle(word).opacity)));
  await place(0.86);
  await expect.poll(async () => {
    const words = await opacity();
    return words[0] - words[words.length - 1];
  }).toBeGreaterThan(0.1);
  const partial = await opacity();
  await expect(title.locator(".scrub-word").first()).toHaveCSS("animation-name", "wipe-word");
  await expect(title.locator(".scrub-word").last()).toHaveCSS("animation-name", "lift-word");
  await place(0.5);
  await expect(title.locator(".scrub-word").last()).toHaveCSS("opacity", "1");
  await place(0.86);
  await expect.poll(async () => (await opacity())[0]).toBeCloseTo(partial[0], 2);
});

test("cards rise with scroll, reverse and respect reduced motion", async ({ page }) => {
  const card = page.locator("#plans .scroll-card");
  const place = (fraction: number) => card.evaluate((el, f) => {
    let top = 0;
    for (let node = el as HTMLElement | null; node; node = node.offsetParent as HTMLElement | null) {
      top += node.offsetTop;
    }
    scrollTo({ top: top - innerHeight * f, behavior: "instant" });
  }, fraction);
  const lift = () => card.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m42);
  await place(0.82);
  await expect.poll(lift).toBeGreaterThan(10);
  await expect.poll(lift).toBeLessThan(30);
  const partial = await lift();
  await place(0.5);
  await expect.poll(lift).toBe(0);
  await place(0.82);
  await expect.poll(lift).toBeCloseTo(partial, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(card).toHaveCSS("transform", "none");
  await expect(page.locator(".hero-card")).toHaveCSS("animation-name", "none");
});

test("the ribbon loops seamlessly and stops with reduced motion", async ({ page }) => {
  const ribbon = page.locator(".section-ribbon");
  await expect(ribbon.getByRole("link")).toHaveCount(6);
  const track = ribbon.locator(".ribbon-track");
  await expect(track).toHaveCSS("animation-duration", "36s");
  const wave = page.locator(".dot-wave-start");
  await expect(wave).toHaveCSS("animation-name", "wave-drift");
  const start = await wave.evaluate(el => getComputedStyle(el).transform);
  await expect.poll(() => wave.evaluate(el => getComputedStyle(el).transform)).not.toBe(start);
  const jump = await track.evaluate(el => {
    const animation = el.getAnimations()[0];
    animation.pause();
    animation.currentTime = 0;
    const start = el.children[0].getBoundingClientRect().x;
    animation.currentTime = Number(animation.effect!.getTiming().duration) - 1;
    return Math.abs(el.children[1].getBoundingClientRect().x - start);
  });
  expect(jump).toBeLessThan(0.2);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(track).toHaveCSS("animation-name", "none");
  await expect(ribbon.locator("[aria-hidden]")).toBeHidden();
  await expect(page.locator(".ambient-field")).toBeHidden();
  await expect(page.getByTestId("typed-phrase")).toBeHidden();
  await expect(page.locator("#plans .scrub-word").last()).toHaveCSS("opacity", "1");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(track).toHaveCSS("animation-name", "ribbon-loop");
  await expect(page.getByTestId("typed-phrase")).toHaveText("Compare cohorts.");
});

test("the rotating title keeps the demo link in place", async ({ page }) => {
  const phrase = page.getByTestId("typed-phrase");
  const top = () => page.locator('main a[href="/lab?dataset=umkm"]').first().evaluate(el => el.getBoundingClientRect().top);
  await expect(phrase).toHaveText("Compare cohorts.");
  const start = await top();
  await expect(phrase).not.toHaveText("Compare cohorts.");
  await expect(phrase).toHaveText("Estimate the loss.", { timeout: 8000 });
  expect(await top()).toBeCloseTo(start, 0);
});

test("explore the coffee case, change a scenario and return from the footer", async ({ page }) => {
  await page.getByRole("link", { name: /02 Cohort comparison/ }).focus();
  await page.keyboard.press("Enter");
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

test("the offer cannot move ahead of its link while scripts are loading", async ({ page }) => {
  let release!: () => void;
  const scripts = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/_next/static/**/*.js*", async route => {
    await scripts;
    await route.continue();
  });
  await page.goto("/?slow-scripts=1", { waitUntil: "commit" });
  const slider = page.locator("#experiment input");
  try {
    await expect(slider).toBeDisabled();
    await expect(page.locator("#experiment a")).toHaveAttribute("href", /reduction=20/);
  } finally {
    release();
  }
  await expect(slider).toBeEnabled();
  await slider.press("ArrowRight");
  await expect(page.locator("#experiment a")).toHaveAttribute("href", /reduction=25/);
});

test("budget picks the affordable audience and the signed report keeps the choice", async ({ page }) => {
  await page.goto("/lab?dataset=komunitas#simulator");
  await expect(page.getByTestId("cohort-range")).toContainText("22.58%–39.06%");
  const input = page.getByRole("spinbutton", { name: /Total spending limit/ });
  const choice = page.getByTestId("budget-choice");
  await input.fill("0");
  await expect(choice).toContainText("No program");
  await input.fill("10000000");
  await expect(choice).toContainText("Every customer");
  await input.fill("1000000");
  await expect(choice).toContainText("Month 2 only");
  await choice.getByRole("button").click();
  await expect(page.getByTestId("program-roi")).toHaveText("1,331%");
  await expect(choice).toContainText("Already selected");
  await page.getByText("How sensitive is the result?").click();
  await expect(page.locator("#simulator table")).toContainText("-100%");
  await page.getByRole("link", { name: /Report/ }).last().click();
  await expect(page.getByText(/Highest contribution within budget · Month 2 only/)).toBeVisible();
  await page.getByRole("button", {name: "Verify signature"}).click();
  await expect(page.getByText("Signature valid")).toBeVisible();
});

test("a price rise with unchanged churn cannot produce program gains", async ({ page }) => {
  await page.goto("/lab?dataset=umkm#simulator");
  const panel = page.locator("#simulator");
  await panel.getByText("Month 3 only", {exact:true}).click();
  for (const [name, value] of [[/Change in churn/, "0"], [/Price change/, "5"], [/Contribution margin/, "30"]] as const) {
    const field = panel.getByRole("spinbutton", {name});
    await field.fill(value);
    await field.press("Enter");
  }
  await expect(page.getByTestId("program-roi")).toHaveText("-100%");
  await expect(page.getByTestId("combined-net")).toContainText("32.7M");
  await panel.getByRole("spinbutton", { name: /Total spending limit/ }).fill("100000000");
  await expect(page.getByTestId("budget-choice")).toContainText("No program");
  await page.getByRole("button", {name: "Bahasa Indonesia"}).click();
  await expect(page.getByTestId("budget-choice")).toContainText("Tanpa program");
  await expect(panel.getByRole("slider", {name:"Margin kontribusi"})).toHaveAttribute("aria-valuenow","30");
});

test("stress results show both wins and losses", async ({ page }) => {
  await page.goto("/limits");
  const panel = page.locator('section[aria-labelledby="stress"]');
  await expect(panel).toContainText("141/180");
  await expect(panel).toContainText("14/30");
  await expect(panel).toContainText("80.74%");
});

test("the scenario survives the report, a reload and a second report", async ({ page }) => {
  await page.goto("/lab?dataset=komunitas#simulator");
  await expect(page.getByTestId("cohort-range")).toContainText("22.58%–39.06%");
  const input = page.getByRole("spinbutton", { name: /Total spending limit/ });
  const choice = page.getByTestId("budget-choice");
  await input.fill("1e30");
  await expect(page.getByRole("alert").filter({ hasText: "Enter a budget between 0 and" })).toBeVisible();
  await input.fill("500000");
  await expect(choice).toContainText("No program");
  await page.getByRole("combobox", { name: /Durations to compare/ }).selectOption("12");
  await expect(choice).toContainText("Month 2 only · 4 months");
  await choice.getByRole("button", { name: "Apply choice" }).click();
  await expect(choice).toContainText("Already selected");
  await page.getByRole("link", { name: /Report/ }).last().click();
  await expect(page.getByText(/Highest contribution within budget · Month 2 only · 4 months/)).toBeVisible();
  await expect(page.getByText(/Active scenario · Month 2 only · 4 months/)).toBeVisible();
  await page.getByRole("link", { name: "Back to the lab" }).click();
  await expect(page.getByTestId("cohort-range")).toContainText("22.58%–39.06%");
  await expect(input).toHaveValue("500000");
  await expect(page.getByTestId("active-scenario")).toContainText("4 months");
  await page.reload();
  await expect(input).toHaveValue("500000");
  await expect(page.getByTestId("budget-choice")).toContainText("Already selected");
  await page.getByRole("link", { name: /Report/ }).last().click();
  await expect(page.getByText(/Active scenario · Month 2 only · 4 months/)).toBeVisible();
});

test("the landing budget link opens the community plan", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Optimize a budget of IDR 1M" }).click();
  await expect(page.getByTestId("budget-choice")).toContainText("Month 2 only · 7 months");
  await expect(page.getByTestId("budget-choice")).toContainText("24 offers tested");
});
