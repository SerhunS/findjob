import { expect, test } from "@playwright/test";
import { ADMIN, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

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

const BASE = () => `http://localhost:${process.env.E2E_PORT ?? 3100}`;

test("tema değişince rayı, başlık bandı, kart ve birincil düğme renk değiştirir ve hepsi geçiş yapar", async ({ browser }) => {
  await resetDb();
  await seedDemo(sql);
  const ctx = await browser.newContext({ colorScheme: "light", baseURL: BASE(), viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await expect(page.getByTestId("job-card").first()).toBeVisible();
  const sel = {
    rail: 'aside[aria-label="Ana gezinme"]',
    band: 'main header[data-surface="ink"], header[data-surface="ink"]',
    card: '[data-testid="job-card"]',
  };
  const sample = () =>
    page.evaluate((s) => {
      const out: Record<string, string> = {};
      for (const [k, q] of Object.entries(s)) {
        const el = document.querySelector(q);
        const cs = el ? getComputedStyle(el) : null;
        out[k] = cs ? `${cs.backgroundColor}|${cs.color}` : "yok";
      }
      return out;
    }, sel);
  const before = await sample();
  // Geçiş sırasında her örneklenen öğede transitionrun olmalı.
  await page.evaluate((s) => {
    const w = window as unknown as { __runs: Record<string, number> };
    w.__runs = {};
    document.addEventListener(
      "transitionrun",
      (e) => {
        const t = e.target as Element;
        for (const [k, q] of Object.entries(s)) if (t.closest(q)) w.__runs[k] = (w.__runs[k] ?? 0) + 1;
      },
      true,
    );
  }, sel);
  await page.getByRole("button", { name: "Karanlık tema" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveClass(/theme-switching/);
  const runs = await page.evaluate(() => (window as unknown as { __runs: Record<string, number> }).__runs);
  await page.waitForTimeout(600);
  await expect(page.locator("html")).not.toHaveClass(/theme-switching/);
  const after = await sample();
  for (const k of Object.keys(sel)) {
    expect(before[k], k).not.toBe("yok");
    expect(after[k], `${k} rengi değişmeli`).not.toBe(before[k]);
    expect(runs[k] ?? 0, `${k} geçiş yapmalı`).toBeGreaterThan(0);
  }
  // Rayın kendisi: ters çevrildi (açıkta siyah, koyuda beyaz).
  expect(before.rail.split("|")[0]).toBe("rgb(14, 14, 15)");
  expect(after.rail.split("|")[0]).toBe("rgb(255, 255, 255)");
  await ctx.close();
});

test("birincil düğme iki temada da yeşil token; geçiş yapar", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "light", baseURL: BASE() });
  const page = await ctx.newPage();
  await page.goto("/giris");
  const btn = page.locator('main button[type="submit"], form button[type="submit"]').first();
  const bg = () => btn.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg()).toBe("rgb(17, 122, 55)"); // açık: #117A37
  await page.evaluate(() => {
    (window as unknown as { __b: number }).__b = 0;
    document.addEventListener("transitionrun", (e) => { if ((e.target as Element).matches('form button[type="submit"]')) (window as unknown as { __b: number }).__b++; }, true);
  });
  await page.getByRole("button", { name: /Sistem teması seçili/ }).click(); // sistem(açık) → açık
  await page.getByRole("button", { name: /Açık tema seçili/ }).click(); // → karanlık
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForTimeout(500);
  expect(await bg()).toBe("rgb(29, 185, 84)"); // koyu: #1DB954
  expect(await page.evaluate(() => (window as unknown as { __b: number }).__b)).toBeGreaterThan(0);
  await ctx.close();
});
