import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PageSkeleton } from "../components/page-skeleton";

test("yükleme iskeleti erişilebilir durum metni verir", () => {
  const html = renderToStaticMarkup(createElement(PageSkeleton, {}));
  assert.match(html, /role="status"/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /sr-only[^>]*>Yükleniyor…</);
});

test("filtre ve satır sayısı ayarlanır", () => {
  const n = (html: string) => html.split("rounded-lg border").length - 1;
  assert.equal(n(renderToStaticMarkup(createElement(PageSkeleton, { filter: false, rows: 3 }))), 3);
  assert.equal(n(renderToStaticMarkup(createElement(PageSkeleton, { rows: 2 }))), 3);
});
