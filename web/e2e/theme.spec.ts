import { expect, test } from "@playwright/test";

test("sistem tercihi izlenir, kullanıcı değiştirebilir, ilk boyamada yanlış tema yok", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark", baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}` });
  const page = await ctx.newPage();
  // İlk yüklemede hiçbir renk geçişi başlamamalı (= önce açık, sonra koyu parlaması yok).
  await page.addInitScript(() => {
    (window as unknown as { __tr: number }).__tr = 0;
    document.addEventListener("transitionrun", () => ((window as unknown as { __tr: number }).__tr += 1), true);
  });
  await page.goto("/giris");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __tr: number }).__tr)).toBe(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(14, 14, 15)");

  // sistem(koyu) → açık
  await page.getByRole("button", { name: /Sistem teması seçili/ }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/dark/); // kalıcı
  await ctx.close();
});

test("tema geçişi ~220 ms; azaltılmış harekette yok", async ({ browser }) => {
  const a = await browser.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}` });
  const p1 = await a.newPage();
  await p1.goto("/giris");
  const d = await p1.evaluate(() => getComputedStyle(document.body).transitionDuration);
  expect(d).toBe("0.22s");
  await a.close();
  const b = await browser.newContext({ reducedMotion: "reduce", baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}` });
  const p2 = await b.newPage();
  await p2.goto("/giris");
  const d2 = await p2.evaluate(() => getComputedStyle(document.body).transitionDuration);
  expect(d2).toBe("0s");
  await b.close();
});
