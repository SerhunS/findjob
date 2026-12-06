import assert from "node:assert/strict";
import { test } from "node:test";
import { displayCompanyName as d } from "./company-name";

const cases: [string, string][] = [
  ["TEMSER ÇELİK İML. ISI MAK. SAN. VE TİC. LTD.ŞTİ.", "Temser Çelik"],
  ["CÖMERTOĞLU OTELCİLİK VE TİC.A.Ş. - DELPHİN HOTELS & RESORTS", "Delphin Hotels & Resorts"],
  ["İSTANBUL", "İstanbul"],
  ["IŞIK", "Işık"],
  ["IŞIK YAZILIM A.Ş.", "Işık Yazılım"],
  ["ISPARTA MOBİLYA SAN. VE TİC. A.Ş.", "Isparta Mobilya"],
  ["KIRMIZI GIDA SANAYİ VE TİCARET ANONİM ŞİRKETİ", "Kırmızı Gıda"],
  ["ANADOLU LİMİTED ŞİRKETİ", "Anadolu"],
  ["ASELSAN ELEKTRONİK SANAYİ VE TİCARET A.Ş.", "Aselsan Elektronik"],
  ["ASELSAN", "Aselsan"],
  ["YILDIZHAN TEKS. SAN. TİC. LTD. ŞTİ.", "Yıldızhan Teks"],
  ["ÖZGÜR BİLİŞİM TEKNOLOJİLERİ A.Ş.", "Özgür Bilişim Teknolojileri"],
  ["MAVİ YAZILIM VE DANIŞMANLIK TİC. LTD. ŞTİ.", "Mavi Yazılım Ve Danışmanlık"],
  ["ŞAHİN TEKNOLOJİ PAZ. İTH. İHR. LTD.ŞTİ.", "Şahin Teknoloji"],
  ["GÜNEŞ ENERJİ HİZ. A.Ş", "Güneş Enerji"],
  ["IBM TÜRKİYE LTD. ŞTİ.", "IBM Türkiye"],
  ["SAP TURKEY", "SAP Turkey"],
  ["ING BANK A.Ş.", "ING Bank"],
  ["THY TEKNİK A.Ş.", "THY Teknik"],
  ["KPMG DANIŞMANLIK", "KPMG Danışmanlık"],
  ["Databricks", "Databricks"],
  ["Databricks, Inc.", "Databricks"],
  ["Acme Corp", "Acme"],
  ["Sektöründe Öncü Firma", "Sektöründe Öncü Firma"],
  ["Gizli Firma", "Gizli Firma"],
  ["Temser Çelik San. ve Tic. Ltd. Şti.", "Temser Çelik"],
  ["ABC INTERNATIONAL LIMITED", "Abc International"],
  ["GLOBAL DIGITAL SOLUTIONS GMBH", "Global Digital Solutions"],
  ["DELPHİN HOTELS & RESORTS", "Delphin Hotels & Resorts"],
  ["E-TİCARET BİLGİ HİZMETLERİ A.Ş.", "E-Ticaret Bilgi"],
  ["ÇAĞRI MERKEZİ A.Ş.", "Çağrı Merkezi"],
  ["BÜYÜK ÖĞRENCİ YURDU LTD ŞTİ", "Büyük Öğrenci Yurdu"],
  ["  ZETA   YAZILIM   A.Ş.  ", "Zeta Yazılım"],
  ["A.Ş.", "A.Ş."], // yalnız hukuki ek kalırsa boş ad üretilmez
  ["", ""],
  ["acme yazılım", "acme yazılım"], // tamamı küçük harf: olduğu gibi
  ["Koç Holding A.Ş.", "Koç Holding"],
  ["3M TÜRKİYE SAN. VE TİC. A.Ş.", "3M Türkiye"],
  ["ARÇELİK A.Ş. - BEKO", "Beko"],
  ["Acme - Careers", "Acme - Careers"], // sol taraf hukuki ek taşımıyorsa tüm ad korunur
  ["KOÇ SİSTEM BİLGİ VE İLETİŞİM HİZMETLERİ A.Ş.", "Koç Sistem Bilgi Ve İletişim"],
  ["MİMAR SİNAN İNŞAAT TAAHHÜT LTD.ŞTİ.", "Mimar Sinan İnşaat Taahhüt"],
];

for (const [input, want] of cases) test(`displayCompanyName(${JSON.stringify(input)})`, () => assert.equal(d(input), want));

test("null ve undefined boş döner", () => {
  assert.equal(d(null), "");
  assert.equal(d(undefined), "");
});
