import { expect, test } from "@playwright/test";

const base = () => `http://localhost:${process.env.E2E_PORT ?? 3100}`;

test("site yalnız koyu temada: açık sistem tercihinde bile koyu, ilk boyamada parlama yok, tema düğmesi yok", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "light", baseURL: base() });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    (window as unknown as { __tr: number }).__tr = 0;
    document.addEventListener("transitionrun", () => ((window as unknown as { __tr: number }).__tr += 1), true);
  });
  for (const path of ["/", "/giris"]) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(10, 10, 11)");
    await expect(page.getByRole("button", { name: /tema/i })).toHaveCount(0);
  }
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { __tr: number }).__tr)).toBe(0);
  await ctx.close();
});

test("birincil düğme yeşil token (#1DB954)", async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: base() });
  const page = await ctx.newPage();
  await page.goto("/giris");
  const bg = await page.getByRole("button", { name: /Giriş yap/ }).first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgb(29, 185, 84)");
  await ctx.close();
});
