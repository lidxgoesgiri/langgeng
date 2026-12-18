import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const path of ["/", "/lab?dataset=umkm", "/limits", "/report", "upload"]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`no serious accessibility violations on ${path} (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.addInitScript(() => localStorage.setItem("langgeng-locale", "en"));
      if (path === "/report") {
        await page.goto("/lab?dataset=umkm");
        await expect(page.getByTestId("sim-saved")).toBeVisible();
        await page.getByRole("link", { name: /Report/ }).last().click();
        await expect(page.getByRole("button", { name: "Verify signature" })).toBeVisible();
      } else if (path === "upload") {
        await page.goto("/");
        await page.locator('input[type="file"]').first().setInputFiles({
          name: "rows.csv", mimeType: "text/csv",
          buffer: Buffer.from("customer_id,join_date,monthly_value\nX,15/01/2026,25\nY,2026-01-01,25"),
        });
        await expect(page.getByRole("dialog")).toContainText("Not a valid date");
      } else {
        await page.goto(path);
      }
      await page.waitForLoadState("networkidle");
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
    });
  }
}
