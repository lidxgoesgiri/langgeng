import { expect, test } from "@playwright/test";

const DIRTY = `customer_id,join_date,churn_date,monthly_value,segment
A1,2026-01-05,,99000,Jakarta
A2,15/01/2026,,99000,Jakarta
A3,2026-02-10,2026-01-01,99000,Bandung
A4,2026-01-11,2026-03-11,79000,Bandung
A5,2026-02-12,,89000,Jakarta
A6,2026-03-02,,-5000,Jakarta
A7,2026-03-04,2026-05-04,Rp 149.000,Bandung
A8,2026-04-20,,99000,Jakarta
`;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("langgeng-locale", "en"));
});

test("golden path: example -> finding -> simulate -> signed report", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("when customers leave");
  await page.getByRole("link", { name: "Open the coffee-shop demo" }).click();

  await expect(page).toHaveURL(/\/lab\?dataset=umkm/);
  const banner = page.getByRole("region", { name: "Most important finding" });
  await expect(banner).toContainText("Mar 2026 cohort lost 39.9%");
  await expect(banner).toContainText("month 3");

  await banner.getByRole("button", { name: "Simulate an intervention" }).click();
  const churn = page.getByRole("slider", { name: "Change in churn" });
  await expect(churn).toBeFocused();
  const saved = page.getByTestId("sim-saved");
  const before = await saved.innerText();
  for (let i = 0; i < 10; i++) await churn.press("ArrowLeft");
  await expect(churn).toHaveAttribute("aria-valuenow", "-30");
  await expect(saved).not.toHaveText(before);

  await page.getByRole("link", { name: /Report/ }).last().click();
  await expect(page.getByText("Includes your simulator scenario: churn -30%")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Langgeng Retention Report/ })).toBeVisible();
  await expect(page.getByText(/three-month trend 7\.5%/)).toBeVisible();
  await expect(page.getByText(/Program ROI and break-even compare offers at the same price/)).toBeVisible();
  // Underscores inside a warning code stay literal instead of turning into emphasis.
  await expect(page.getByText(/COHORT_SPIKE_EXCLUDED: baseline omits/)).toBeVisible();
  // Keyboard activation: also proves the report actions work without a pointer.
  await page.getByRole("button", { name: "Verify signature" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Signature valid")).toBeVisible();
  await page.getByRole("button", { name: "Test tamper detection" }).click();
  await expect(page.getByText(/signature no longer matches/)).toBeVisible();
  // The report fits the screen, so its actions stay reachable on a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("messy CSV: rows reported with line numbers, valid rows analysed", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "customers.csv", mimeType: "text/csv", buffer: Buffer.from(DIRTY) });
  const dialog = page.getByRole("dialog", { name: "Check your CSV" });
  await expect(dialog).toContainText("5 of 8 rows can be analysed");
  if ((page.viewportSize()?.width ?? 0) < 640) {
    await expect(dialog.getByRole("listitem").first()).toContainText("Not a valid date");
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  } else {
    await expect(dialog.getByRole("row", { name: /^3 join_date/ })).toContainText("Not a valid date");
  }
  await dialog.getByRole("button", { name: "Analyse 5 valid rows" }).click();
  await expect(page).toHaveURL(/source=upload/);
  await expect(page.getByText("Your CSV", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Forecast hidden")).toBeVisible();
});

test("KPI numbers land exactly on the engine values, in the active language", async ({ page }) => {
  await page.goto("/lab?dataset=umkm");
  const active = page.getByTestId("kpi-active");
  await active.scrollIntoViewIfNeeded(); // the count-up starts once the strip is on screen
  await expect(active).toHaveText("1,238");
  await page.getByRole("radio", { name: "Weekend Code Club" }).click();
  await expect(active).toHaveText("541");
  await page.getByText("Month 2 only", { exact: true }).click();
  await expect(page.getByTestId("all-comparison")).toContainText("Every customer");
  await page.getByRole("radio", { name: "Kopi Pagi" }).click();
  await page.getByRole("button", { name: "Bahasa Indonesia" }).click();
  await expect(active).toHaveText("1.238");
});

test("language toggle switches the lab to Indonesian", async ({ page }) => {
  await page.goto("/lab?dataset=komunitas");
  await expect(page.getByRole("region", { name: "Most important finding" })).toContainText("month 2");
  await page.getByRole("button", { name: "Bahasa Indonesia" }).click();
  await expect(page.getByRole("region", { name: "Temuan terpenting" })).toContainText("bulan ke-2");
});
