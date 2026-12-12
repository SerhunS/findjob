"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Hero'daki 3D boş ofis koltuğu (three.js, yalnız bu bileşende ve tembel yüklenir).
 * Sürükleyince döner, kaydırınca kendi çevrilir, alan seçilince ("fj:spin") bir tur atar.
 * WebGL yoksa ya da yüklenemezse sessizce boş kalır; sayfa metni etkilenmez.
 */
export function ChairStage({ className }: { className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    let disposed = false;
    let cleanup = () => {};
    import("three")
      .then((T) => {
        if (disposed) return;
        cleanup = build(T, stage, () => setReady(true));
      })
      .catch(() => {});
    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div ref={ref} role="img" aria-label="Boş bir ofis koltuğunun 3D modeli. Sürükleyerek çevirebilirsin." className={cn("relative cursor-grab touch-pan-y active:cursor-grabbing [&_canvas]:block [&_canvas]:size-full", className)}>
      <p aria-hidden="true" className={cn("pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-surface px-3.5 py-2 text-[13px] font-semibold transition-opacity", ready ? "opacity-100" : "opacity-0")} data-hint>
        Sürükle, çevir
      </p>
    </div>
  );
}

type Three = typeof import("three");

function build(T: Three, stage: HTMLDivElement, onReady: () => void) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let renderer: import("three").WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return () => {};
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  stage.prepend(renderer.domElement);

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(25, 1, 0.1, 30);
  cam.position.set(0, 1.05, 4.6);
  cam.lookAt(0, 0.66, 0);

  // Ortam ışığı: basit bir oda ve parlak paneller (PMREM ile yansıma haritası).
  const pm = new T.PMREMGenerator(renderer);
  const env = new T.Scene();
  env.add(new T.Mesh(new T.BoxGeometry(12, 12, 12), new T.MeshBasicMaterial({ color: 0x3a3c42, side: T.BackSide })));
  const panel = (w: number, h: number, pos: [number, number, number], rot: [number, number], c: [number, number, number]) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide }));
    m.position.set(...pos);
    m.rotation.set(rot[0], rot[1], 0);
    env.add(m);
  };
  panel(7, 7, [0, 5.8, 0], [Math.PI / 2, 0], [5, 5, 5]);
  panel(3, 5, [-5.8, 1.8, 1], [0, Math.PI / 2], [3.2, 3.2, 3.4]);
  panel(3, 4, [5.8, 2, -1.5], [0, -Math.PI / 2], [2.4, 2.4, 2.6]);
  panel(12, 12, [0, -5.9, 0], [-Math.PI / 2, 0], [0.85, 0.8, 0.22]); // sarı zeminden yansıyan ışık
  const envTex = pm.fromScene(env, 0.04).texture;
  scene.environment = envTex;
  const key = new T.DirectionalLight(0xfffbf0, 1.25);
  key.position.set(2.5, 4, 3);
  scene.add(key, new T.HemisphereLight(0xffffff, 0xb8b040, 0.35));

  /** Süperelips: yuvarlak köşeli, kabarık yastık biçimi; normaller analitik (dikiş yok). bend: z += bend·(x/ax)² */
  const pill = (ax: number, ay: number, az: number, ex: number, ey: number, ez: number, bend = 0, seg = 64) => {
    const g = new T.SphereGeometry(1, seg, Math.round(seg * 0.75));
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const sp = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
    const gp = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** (2 / e - 1);
    for (let i = 0; i < p.count; i++) {
      const X = ax * sp(p.getX(i), ex);
      const Y = ay * sp(p.getY(i), ey);
      const Z = az * sp(p.getZ(i), ez);
      const u = X / ax;
      const nz = gp(Z / az, ez) / az / ez;
      const ny = gp(Y / ay, ey) / ay / ey;
      const nx = gp(u, ex) / ax / ex - ((2 * bend * u) / ax) * nz;
      const l = Math.hypot(nx, ny, nz) || 1;
      p.setXYZ(i, X, Y, Z + bend * u * u);
      n.setXYZ(i, nx / l, ny / l, nz / l);
    }
    p.needsUpdate = n.needsUpdate = true;
    return g;
  };

  const noise = document.createElement("canvas");
  noise.width = noise.height = 128;
  const nx = noise.getContext("2d")!;
  const img = nx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 150 + Math.random() * 80;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  nx.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(noise);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(6, 6);

  const fabric = new T.MeshPhysicalMaterial({ color: 0x1c2029, roughness: 0.9, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new T.Color(0x4a5368), roughnessMap: tex, envMapIntensity: 0.22 });
  const metal = new T.MeshStandardMaterial({ color: 0xdadde3, metalness: 1, roughness: 0.2 });
  const plastic = new T.MeshStandardMaterial({ color: 0x0e1014, roughness: 0.4, envMapIntensity: 0.45 });
  const M = (g: import("three").BufferGeometry, m: import("three").Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    return o;
  };

  const pivot = new T.Group();
  const c = new T.Group();
  pivot.add(c);
  scene.add(pivot);
  c.add(M(pill(0.265, 0.052, 0.255, 0.24, 0.75, 0.24), fabric, 0, 0.5, 0.02)); // oturak
  c.add(M(pill(0.115, 0.024, 0.125, 0.35, 0.6, 0.35), plastic, 0, 0.435, 0)); // mekanizma
  c.add(M(pill(0.235, 0.315, 0.042, 0.3, 0.32, 0.7, 0.07), fabric, 0, 0.95, -0.27, -0.12)); // sırtlık
  c.add(M(pill(0.15, 0.062, 0.034, 0.35, 0.4, 0.7, 0.05), fabric, 0, 1.37, -0.33, -0.2)); // başlık
  const spine = new T.CatmullRomCurve3([
    new T.Vector3(0, 0.45, -0.08),
    new T.Vector3(0, 0.47, -0.26),
    new T.Vector3(0, 0.62, -0.33),
    new T.Vector3(0, 0.95, -0.34),
    new T.Vector3(0, 1.28, -0.37),
    new T.Vector3(0, 1.35, -0.37),
  ]);
  c.add(M(new T.TubeGeometry(spine, 60, 0.02, 14), plastic));
  for (const s of [-1, 1]) {
    c.add(M(pill(0.016, 0.11, 0.022, 0.5, 0.5, 0.5), plastic, s * 0.285, 0.58, -0.02));
    c.add(M(pill(0.06, 0.012, 0.02, 0.5, 0.5, 0.5), plastic, s * 0.24, 0.47, -0.02));
    c.add(M(pill(0.04, 0.016, 0.135, 0.32, 0.6, 0.32), plastic, s * 0.29, 0.695, 0));
  }
  c.add(M(new T.CylinderGeometry(0.021, 0.021, 0.2, 32), metal, 0, 0.33, 0)); // amortisör
  c.add(M(new T.CylinderGeometry(0.034, 0.04, 0.17, 32), plastic, 0, 0.16, 0));
  c.add(M(new T.CylinderGeometry(0.06, 0.065, 0.06, 32), metal, 0, 0.085, 0));
  for (let i = 0; i < 5; i++) {
    const leg = new T.Group();
    leg.rotation.y = (i * Math.PI * 2) / 5 + 0.31;
    leg.add(M(pill(0.17, 0.019, 0.027, 0.45, 0.55, 0.45), metal, 0.21, 0.08, 0, 0, 0, -0.11));
    const w = new T.Group();
    w.position.set(0.385, 0.033, 0);
    w.add(M(new T.CylinderGeometry(0.031, 0.031, 0.016, 28), plastic, 0, 0, -0.011, Math.PI / 2));
    w.add(M(new T.CylinderGeometry(0.031, 0.031, 0.016, 28), plastic, 0, 0, 0.011, Math.PI / 2));
    w.add(M(pill(0.012, 0.022, 0.014, 0.5, 0.5, 0.5), plastic, 0, 0.035, 0));
    leg.add(w);
    c.add(leg);
  }

  // Yumuşak gölge lekesi.
  const sc = document.createElement("canvas");
  sc.width = sc.height = 256;
  const sx = sc.getContext("2d")!;
  const gr = sx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, "rgba(20,22,10,.5)"); // tokens-ok: 3D sahne gölgesi
  gr.addColorStop(0.45, "rgba(20,22,10,.22)"); // tokens-ok: 3D sahne gölgesi
  gr.addColorStop(1, "rgba(20,22,10,0)"); // tokens-ok: 3D sahne gölgesi
  sx.fillStyle = gr;
  sx.fillRect(0, 0, 256, 256);
  const shadowMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false });
  scene.add(M(new T.PlaneGeometry(1.3, 1.3), shadowMat, 0, 0.001, 0, -Math.PI / 2));

  let yaw = 0.75;
  let vel = 0;
  let extra = 0;
  let drag = false;
  let auto = true;
  let lx = 0;
  let visible = true;
  const hint = stage.querySelector<HTMLElement>("[data-hint]");

  const size = () => {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    cam.aspect = r.width / r.height;
    cam.fov = cam.aspect < 0.9 ? 30 : 25;
    cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size);
  ro.observe(stage);
  size();
  const io = new IntersectionObserver((es) => (visible = es[0]?.isIntersecting ?? true));
  io.observe(stage);

  const down = (e: PointerEvent) => {
    drag = true;
    auto = false;
    lx = e.clientX;
    vel = 0;
    stage.setPointerCapture(e.pointerId);
    if (hint) hint.style.opacity = "0";
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const d = (e.clientX - lx) * 0.009;
    lx = e.clientX;
    yaw += d;
    vel = d;
  };
  const up = () => (drag = false);
  const spin = () => {
    if (!reduce) extra += Math.PI * 0.9;
  };
  stage.addEventListener("pointerdown", down);
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
  window.addEventListener("fj:spin", spin);

  let raf = 0;
  let last = performance.now();
  const t0 = last;
  let shown = false;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible || document.hidden) return;
    if (!drag) {
      yaw += vel;
      vel *= 0.93;
      if (auto && !reduce) yaw += dt * 0.22;
    }
    extra *= 0.9;
    // Hero kaydırıldıkça koltuk döner ve yükselir (hero yüksekliğine göre 0–1).
    const hero = stage.closest("section");
    const h = hero?.offsetHeight || window.innerHeight;
    const sp = reduce ? 0 : Math.min(1, Math.max(0, window.scrollY / h));
    pivot.rotation.y = yaw + sp * Math.PI * 1.1 + extra;
    pivot.position.y = (reduce ? 0 : Math.sin((now - t0) / 1400) * 0.012) + sp * 0.25;
    shadowMat.opacity = 1 - sp * 0.8;
    renderer.render(scene, cam);
    if (!shown) {
      shown = true;
      onReady();
    }
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    stage.removeEventListener("pointerdown", down);
    stage.removeEventListener("pointermove", move);
    stage.removeEventListener("pointerup", up);
    stage.removeEventListener("pointercancel", up);
    window.removeEventListener("fj:spin", spin);
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
    tex.dispose();
    envTex.dispose();
    pm.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
