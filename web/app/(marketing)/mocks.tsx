import { cn } from "@/lib/utils";

/* Ana sayfadaki ürün görselleri: gerçek arayüzün statik, dekoratif kopyaları (aria-hidden, etkileşimsiz).
   Firma ve ilan adları kurgusaldır. */

export function Window({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("overflow-hidden rounded-xl border border-line bg-surface text-left text-fg", className)}>
      <div className="flex h-9 items-center gap-3 border-b border-line bg-surface-2 px-3">
        <span className="flex gap-1.5">
          <i className="size-2.5 rounded-full bg-line-strong" />
          <i className="size-2.5 rounded-full bg-line-strong" />
          <i className="size-2.5 rounded-full bg-line-strong" />
        </span>
        <span className="caption-mono truncate text-xs text-fg-muted">{title}</span>
      </div>
      {children}
    </div>
  );
}

function Chip({ on, children }: { on?: boolean; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-7 items-center rounded-sm border px-2.5 text-xs font-medium", on ? "border-primary bg-primary text-primary-foreground" : "border-line text-fg-muted")}>{children}</span>
  );
}

function Tag({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "ok" | "warn" | "default" }) {
  const t = { muted: "border-line text-fg-muted", ok: "border-ok text-ok", warn: "border-warn text-warn", default: "border-line-strong text-fg" }[tone];
  return <span className={cn("inline-flex items-center rounded-sm border px-1.5 text-[11px] font-medium leading-5", t)}>{children}</span>;
}

function JobRow({ title, meta, tags }: { title: string; meta: string; tags: [string, ("muted" | "ok" | "warn" | "default")?][] }) {
  return (
    <div className="grid gap-1.5 border-b border-line px-4 py-3 last:border-b-0">
      <p className="text-sm font-semibold leading-snug">{title}</p>
      <p className="caption-mono text-xs text-fg-muted">{meta}</p>
      <p className="flex flex-wrap gap-1.5">{tags.map(([t, tone]) => <Tag key={t} tone={tone}>{t}</Tag>)}</p>
    </div>
  );
}

export function HeroMock() {
  const nav = ["İlanlar", "Firmalar", "Doğrulama", "Temas", "Takip"];
  return (
    <Window title="findjob / ilanlar" className="mx-auto w-full max-w-5xl">
      <div className="grid md:grid-cols-[168px_1fr]">
        <div className="hidden border-r border-line bg-bg py-3 md:block">
          {nav.map((n, i) => (
            <p key={n} className={cn("relative flex h-9 items-center gap-3 px-4 text-sm text-fg-muted", i === 0 && "bg-surface-2 font-semibold text-fg")}>
              {i === 0 && <span className="absolute inset-y-1 left-0 w-0.5 bg-accent" />}
              <span className="caption-mono w-5 text-xs text-fg-subtle">0{i + 1}</span>
              {n}
            </p>
          ))}
        </div>
        <div>
          <div className="flex gap-5 border-b border-line px-4 pt-3 text-sm">
            <span className="-mb-px border-b-2 border-accent pb-2.5 font-semibold">Yeni</span>
            <span className="pb-2.5 text-fg-muted">Tümü</span>
            <span className="pb-2.5 text-fg-muted">Paket hazır</span>
            <span className="hidden pb-2.5 text-fg-muted sm:inline">Başvurulan</span>
          </div>
          <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-3">
            <Chip on>Stajyer</Chip>
            <Chip on>Junior</Chip>
            <Chip on>Backend</Chip>
            <Chip on>Mobil</Chip>
          </div>
          <JobRow title="Backend Engineer (Junior)" meta="Örnek Yazılım · İstanbul · Greenhouse" tags={[["Uzaktan", "ok"], ["Junior", "default"], ["Backend"]]} />
          <JobRow title="Yazılım Mühendisliği Stajyeri" meta="Örnek Teknoloji · İzmir · kariyer.net" tags={[["Stajyer", "default"], ["Fullstack"]]} />
          <JobRow title="Mobil Geliştirici" meta="Örnek Mobil · Uzaktan · Lever" tags={[["Uzaktan", "ok"], ["Junior", "default"], ["Mobil"], ["Paket hazır", "warn"]]} />
        </div>
      </div>
    </Window>
  );
}

export function FiltersMock() {
  return (
    <Window title="ilanlar / filtreler">
      <div className="grid gap-4 border-b border-line p-4">
        <div>
          <p className="caption-mono mb-2 text-xs text-fg-muted">seviye</p>
          <div className="flex flex-wrap gap-1.5"><Chip on>Stajyer</Chip><Chip on>Yeni mezun</Chip><Chip>Junior</Chip><Chip>Mid</Chip><Chip>Senior</Chip></div>
        </div>
        <div>
          <p className="caption-mono mb-2 text-xs text-fg-muted">alan · en fazla 5</p>
          <div className="flex flex-wrap gap-1.5"><Chip on>Backend</Chip><Chip on>Fullstack</Chip><Chip on>DevOps / Cloud</Chip><Chip>Frontend</Chip><Chip>Mobil</Chip><Chip>Veri / Yapay zekâ</Chip><Chip>Test / QA</Chip></div>
        </div>
      </div>
      <JobRow title="Platform Engineer" meta="Örnek Bulut · Uzaktan · Ashby" tags={[["Uzaktan", "ok"], ["Yeni mezun", "default"], ["DevOps / Cloud"]]} />
      <JobRow title="Backend Developer" meta="Örnek Yazılım · Ankara · Remotive" tags={[["Stajyer", "default"], ["Backend"]]} />
    </Window>
  );
}

function Line({ w }: { w: string }) {
  return <i className="block h-1.5 rounded-full bg-line-strong/60" style={{ width: w }} />;
}

export function CvMock() {
  return (
    <Window title="profil / gerçeklerin → cv">
      <div className="grid sm:grid-cols-[1fr_1.15fr]">
        <div className="border-b border-line p-4 sm:border-b-0 sm:border-r">
          <p className="caption-mono mb-3 text-xs text-fg-muted">senin girdiğin gerçekler</p>
          <ul className="grid gap-2 text-sm">
            {["Staj: REST API geliştirme", "Proje: Gerçek zamanlı sohbet", "Proje: Android not uygulaması", "Beceri: PostgreSQL, Docker"].map((f) => (
              <li key={f} className="rounded-sm border border-line px-2.5 py-1.5">{f}</li>
            ))}
          </ul>
        </div>
        <div className="p-4">
          <div className="mb-3 flex flex-wrap gap-1.5"><Chip on>Backend</Chip><Chip>Mobil</Chip><Chip>Fullstack</Chip></div>
          <div className="grid gap-2.5 rounded-md border border-line bg-bg p-3.5">
            <p className="text-sm font-semibold">Ad Soyad · Backend CV</p>
            <Line w="92%" /><Line w="70%" />
            <p className="caption-mono pt-1 text-xs text-fg-muted">seçilen gerçekler</p>
            <Line w="84%" /><Line w="60%" /><Line w="76%" />
          </div>
        </div>
      </div>
    </Window>
  );
}

export function VerifyMock() {
  return (
    <Window title="doğrulama / firma">
      <div className="grid gap-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-semibold">Örnek Yazılım A.Ş.</p>
            <p className="caption-mono text-xs text-fg-muted">örnek.com · İstanbul · yazılım</p>
          </div>
          <Tag tone="warn">Doğrulanıyor</Tag>
        </div>
        <ul className="grid gap-2 text-sm">
          {[["Resmi site açık, şirket sayfası var", true], ["Ticaret sicil kaydı bulundu", true], ["Aktif yazılım ilanı var", false]].map(([t, ok]) => (
            <li key={t as string} className="flex items-center gap-2.5 rounded-sm border border-line px-2.5 py-1.5">
              <span className={cn("grid size-4 shrink-0 place-items-center rounded-full border text-[10px]", ok ? "border-ok text-ok" : "border-line-strong text-fg-subtle")}>{ok ? "✓" : "–"}</span>
              {t as string}
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <span className="inline-flex h-9 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground">Onayla</span>
          <span className="inline-flex h-9 items-center rounded-sm border border-control px-4 text-sm font-medium">Ele</span>
        </div>
      </div>
    </Window>
  );
}

export function MailMock() {
  return (
    <Window title="temas / mail taslağı">
      <div className="grid gap-3 p-4 text-sm">
        <p className="grid grid-cols-[3.5rem_1fr] gap-2 border-b border-line pb-2"><span className="caption-mono text-xs text-fg-muted">kime</span>ik@ornek.com</p>
        <p className="grid grid-cols-[3.5rem_1fr] gap-2 border-b border-line pb-2"><span className="caption-mono text-xs text-fg-muted">konu</span>Backend Engineer başvurusu</p>
        <div className="grid gap-2 py-1"><Line w="95%" /><Line w="88%" /><Line w="64%" /></div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-bg px-3 py-2.5">
          <span className="text-fg-muted">Mail uygulamanda açılır. Göndermek sende.</span>
          <span className="inline-flex h-8 items-center rounded-sm border border-control px-3 text-xs font-medium">Mail penceresinde aç</span>
        </div>
      </div>
    </Window>
  );
}
