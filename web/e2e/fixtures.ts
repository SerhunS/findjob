import { test as base, type Page } from "@playwright/test";

export { expect } from "@playwright/test";
export type { Page } from "@playwright/test";

// loading.tsx akışı: React, gösterilen içeriğin gizli kopyasını (div#S:n) kısa süre DOM'da bırakır; anlık okuma ve strict
// locator'lar çift sayar. goto bu kopya gidene kadar bekler.
/** loading.tsx iskeleti ve gizli akış kopyası gidene kadar bekler (tıklama sonrası anlık okumalardan önce kullan). */
export const settled = (page: Page) => page.waitForFunction(() => !document.querySelector('[id^="S:"], [data-testid="page-skeleton"]'));

/** page.goto'yu sarar: her gezinmeden sonra akış kopyası ve iskelet gidene kadar bekler (browser.newContext ile açılan sayfalar için de). */
export function settleGoto(page: Page): Page {
  const goto = page.goto.bind(page);
  page.goto = async (...a: Parameters<typeof goto>) => {
    const r = await goto(...a);
    await settled(page);
    return r;
  };
  return page;
}

export const test = base.extend({
  page: async ({ page }, provide) => {
    await provide(settleGoto(page));
  },
});
