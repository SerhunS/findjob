#!/usr/bin/env python3
"""F0-1: GitHub Actions runner'larından ilan kaynaklarına erişim ölçümü. Yalnızca standart kütüphane.
Çıktı: küçük JSON (ham yanıt yok). Kullanım: python spike/kaynak_testi.py <cikti.json>"""
import json, sys, time, datetime, urllib.request, urllib.error

TIMEOUT = 20
UA_DUZ = "findjob-spike/0.1 (+python-urllib)"
UA_TARAYICI = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
               "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
KARIYER = "https://candidatewebapigw.kariyer.net"
kariyer_istek = 0
KARIYER_LIMIT = 10


def ham(url, yontem="GET", govde=None, ua=UA_DUZ, basliklar=None):
    h = {"User-Agent": ua, "Accept": "application/json"}
    h.update(basliklar or {})
    data = json.dumps(govde).encode() if govde is not None else None
    if data:
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, method=yontem, headers=h)
    t0 = time.time()
    durum, hdr, body, hata = None, {}, b"", None
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            durum, hdr, body = r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        durum, hdr = e.code, dict(e.headers)
        try:
            body = e.read()
        except Exception:
            body = b""
        hata = f"HTTPError {e.code}"
    except Exception as e:
        hata = f"{type(e).__name__}: {e}"[:300]
    sure = round(time.time() - t0, 2)
    return {"durum": durum, "sure_sn": sure, "boyut_bayt": len(body), "hata": hata,
            "_hdr": {k.lower(): v for k, v in hdr.items()}, "_body": body}


def json_coz(m):
    try:
        return json.loads(m["_body"].decode("utf-8", "replace"))
    except Exception:
        return None


def temiz(m, kayit_sayisi=None, ilk=None, **ek):
    o = {k: v for k, v in m.items() if not k.startswith("_")}
    o["kayit_sayisi"] = kayit_sayisi
    o["ilk_kayit"] = ilk
    o["content_type"] = m["_hdr"].get("content-type")
    if m["durum"] is None or m["durum"] >= 400 or kayit_sayisi is None:
        o["govde_ilk300"] = m["_body"].decode("utf-8", "replace")[:300]
        if o["hata"] and m["durum"] is None:
            o["hata"] = o["hata"][:300]
    o.update(ek)
    return o


def kanit(m):
    return {"durum": m["durum"], "server": m["_hdr"].get("server"), "cf_ray": m["_hdr"].get("cf-ray"),
            "content_type": m["_hdr"].get("content-type"), "hata": m["hata"],
            "govde_ilk300": m["_body"].decode("utf-8", "replace")[:300]}


def kariyer(url, yontem="GET", govde=None, ua=UA_DUZ):
    global kariyer_istek
    if kariyer_istek >= KARIYER_LIMIT:
        return None
    kariyer_istek += 1
    return ham(url, yontem, govde, ua)


def kariyer_arama(sayfa, size, ua=UA_DUZ):
    g = {"currentPage": sayfa, "size": size, "sortType": "SortByDate", "sortDirection": "Ascending"}
    m = kariyer(f"{KARIYER}/search", "POST", g, ua)
    if m is None:
        return None, None, None
    d = json_coz(m)
    items = ((((d or {}).get("data") or {}).get("jobs") or {}).get("items")) if isinstance(d, dict) else None
    ilk = None
    if items:
        ilk = {"baslik": items[0].get("title"), "firma": items[0].get("companyName")}
    return m, items, ilk


def liste_ilk(items, bk, fk):
    if not items:
        return None
    return {"baslik": items[0].get(bk), "firma": items[0].get(fk)}


def basit(ad, url, cozucu):
    m = ham(url)
    d = json_coz(m)
    try:
        n, ilk = cozucu(d) if d is not None and m["durum"] == 200 else (None, None)
    except Exception as e:
        n, ilk = None, None
        m["hata"] = f"cozum_hatasi: {e}"[:300]
    return temiz(m, n, ilk, url=url)


def main(cikti):
    sonuc = {"zaman_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "kaynaklar": {}}
    # runner IP
    m = ham("https://ipinfo.io/json")
    d = json_coz(m) if m["durum"] == 200 else None
    sonuc["runner"] = ({"ip": d.get("ip"), "ulke": d.get("country"), "sehir": d.get("city"), "org": d.get("org")}
                       if isinstance(d, dict) else {"atlandi": True, "durum": m["durum"], "hata": m["hata"]})
    K = sonuc["kaynaklar"]

    # kariyer.net arama (düz UA)
    kar = {}
    m, items, ilk = kariyer_arama(1, 50)
    kar["arama_s1_size50"] = temiz(m, len(items) if items is not None else None, ilk)
    jid = None
    if items:
        jid = str(items[0].get("id"))
    kar["_engel_kaniti"] = kanit(m) if (m["durum"] is None or m["durum"] >= 400) else None
    for sayfa in (1, 2, 3):
        time.sleep(2)
        m2, it2, ilk2 = kariyer_arama(sayfa, 2000)
        kar[f"arama_s{sayfa}_size2000"] = temiz(m2, len(it2) if it2 is not None else None, ilk2)
        if jid is None and it2:
            jid = str(it2[0].get("id"))
    # ilan detayı
    if jid:
        time.sleep(2)
        m3 = kariyer(f"{KARIYER}/job?jobId={jid}")
        d3 = json_coz(m3)
        gen = (((d3 or {}).get("data") or {}).get("jobGeneralInformation")) if isinstance(d3, dict) else None
        kar["ilan_detay"] = temiz(m3, 1 if gen else None,
                                  {"baslik": (gen or {}).get("title") or (gen or {}).get("positionName"),
                                   "firma": (gen or {}).get("companyName")} if gen else None,
                                  detay_metin_var=bool(gen and (gen.get("qualifications") or gen.get("qualificationsWithHtml"))))
    else:
        kar["ilan_detay"] = {"atlandi": "aramadan jobId alinamadi"}
    # tarayıcı UA ile bir kez daha (arama s1 size 50)
    time.sleep(2)
    mb, itb, ilkb = kariyer_arama(1, 50, ua=UA_TARAYICI)
    if mb is not None:
        kar["arama_s1_size50_tarayici_ua"] = temiz(mb, len(itb) if itb is not None else None, ilkb)
        kar["_tarayici_ua_kaniti"] = kanit(mb)
    kar["_toplam_istek"] = kariyer_istek
    K["kariyer.net"] = kar

    # diğer kaynaklar
    K["remotive"] = basit("remotive", "https://remotive.com/api/remote-jobs?limit=20",
                          lambda d: (len(d["jobs"]), liste_ilk(d["jobs"], "title", "company_name")))
    K["remoteok"] = basit("remoteok", "https://remoteok.com/api",
                          lambda d: (len(d) - 1, {"baslik": d[1].get("position"), "firma": d[1].get("company")}))
    K["arbeitnow"] = basit("arbeitnow", "https://www.arbeitnow.com/api/job-board-api",
                           lambda d: (len(d["data"]), liste_ilk(d["data"], "title", "company_name")))
    K["jobicy"] = basit("jobicy", "https://jobicy.com/api/jobs?count=20",
                        lambda d: (len(d["jobs"]), liste_ilk(d["jobs"], "jobTitle", "companyName")))
    for slug in ("gitlab", "stripe"):
        r = basit("gh", f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs",
                  lambda d: (len(d["jobs"]), {"baslik": d["jobs"][0].get("title"), "firma": None}))
        r["slug"] = slug
        K["greenhouse"] = r
        if r["durum"] == 200:
            break
    for slug in ("spotify", "palantir"):
        r = basit("lever", f"https://api.lever.co/v0/postings/{slug}?mode=json",
                  lambda d: (len(d), {"baslik": d[0].get("text"), "firma": None}))
        r["slug"] = slug
        K["lever"] = r
        if r["durum"] == 200 and r["kayit_sayisi"] is not None:
            break
    for slug in ("ashby", "linear"):
        r = basit("ashby", f"https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true",
                  lambda d: (len(d["jobs"]), {"baslik": d["jobs"][0].get("title"), "firma": None}))
        r["slug"] = slug
        r["not"] = "uç nokta D1 §2'den; D1'de [D] (belgeden) işaretli"
        K["ashby"] = r
        if r["durum"] == 200 and r["kayit_sayisi"] is not None:
            break
    else:
        K["ashby"]["not"] = "doğrulanmadı (200 + kayıt alınamadı)"
    with open(cikti, "w", encoding="utf-8") as f:
        json.dump(sonuc, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: (v if k != "kaynaklar" else list(v)) for k, v in sonuc.items()}, ensure_ascii=False))
    for ad, v in K.items():
        if ad == "kariyer.net":
            for a, x in v.items():
                if isinstance(x, dict) and "durum" in x:
                    print("kariyer", a, x.get("durum"), x.get("kayit_sayisi"), x.get("sure_sn"))
        else:
            print(ad, v.get("durum"), v.get("kayit_sayisi"), v.get("sure_sn"))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "sonuc.json")
