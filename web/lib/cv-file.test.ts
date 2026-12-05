import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDocx, buildPdf, CV_LINES } from "../e2e/cv-fixtures";
import { extractCvRules } from "./cv-extract";
import { fileToText, sniff } from "./cv-file";

test("PDF ve DOCX: ilk baytlarla tür tanıma ve metin ayıklama", async () => {
  for (const [type, buf] of [["pdf", buildPdf(CV_LINES)], ["docx", await buildDocx(CV_LINES)]] as const) {
    assert.equal(sniff(buf), type);
    const kinds = extractCvRules(await fileToText(buf, type)).map((d) => d.kind);
    assert.deepEqual(kinds, ["contact", "summary", "experience", "education", "skill", "skill", "link"]);
  }
});

test("yanlış türler reddedilir (uzantıya değil içeriğe bakılır)", async () => {
  assert.equal(sniff(Buffer.from("düz metin")), null);
  assert.equal(sniff(Buffer.from("PK\x03\x04 başka bir zip")), null);
  assert.equal(sniff(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])), null); // eski .doc
  assert.equal(sniff(Buffer.from("MZ\x90\x00")), null);
});
