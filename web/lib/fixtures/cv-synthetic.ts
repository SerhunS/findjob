// Tamamen uydurma kişi ve veriler (gerçek bir CV değildir); şablonla aynı yapı ve uzunluklarda: 2 sayfaya yayılır.
import type { FactRow } from "../cv-doc";

export const SYNTH_NAME = "Defne Karaca Yıldız";

const exp = (company: string, location: string, title: string, start: string, end: string, bullets: string[]): FactRow => ({ kind: "experience", data: { company, location, title, start, end, bullets } });

export const SYNTH_FACTS: FactRow[] = [
  { kind: "contact", data: { headline: "Software Engineer", location: "Bursa, Turkey", phone: "+90 555 000 12 34", email: "defne.karaca@example.com" } },
  { kind: "link", data: { label: "LinkedIn", url: "https://www.linkedin.com/in/defne-karaca-example" } },
  { kind: "link", data: { label: "GitHub", url: "https://github.com/defnekaraca-example" } },
  {
    kind: "summary",
    data: {
      text: "Software Engineer with hands-on experience in logistics platforms, REST services and release automation (Orbita Freight depots, Nimbus Retail stores). Experienced in maintenance windows, incident handling, root cause analysis, escalation and technical documentation. Strong in TypeScript, Python, SQL and Linux tooling with a focus on observability and reliable deployments.",
    },
  },
  exp("Kestrel Support Labs", "Remote (EU clients)", "Technical Specialist", "2026-10", "", [
    "Provide remote incident support for warehouse scanning and order tracking platforms: troubleshoot Windows, Wi-Fi, barcode gateways, printers and label services.",
    "Diagnose connectivity and configuration faults end to end and escalate software defects to developers with clear documentation.",
    "Communicate fault status and resolutions clearly to non-technical customers.",
  ]),
  exp("Municipal Data Office of Bursa", "Bursa, Turkey", "Systems & Infrastructure Engineering Intern", "2026-04", "2026-06", [
    "Reviewed switch configurations, maintained server room infrastructure and resolved IT fault tickets, including camera system issues.",
    "Fixed mail misclassification for 20+ accounts by identifying SPF/DKIM/DMARC misconfigurations and restored all affected users within 1 day.",
    "Root-caused SMS 2FA failures caused by a 3-system desync (identity management, directory, SMS gateway) and documented the fix.",
    "Redesigned the object-storage backup pipeline (incremental sync, compression, checksums), reducing transfer time by ~40%.",
    "Prioritized and triaged fault tickets independently under time pressure.",
  ]),
  exp("Fabrikam Networks", "Istanbul, Turkey", "Network Engineer Intern", "2025-06", "2025-08", [
    "Supported upgrades of traffic-inspection platforms on a carrier's live production infrastructure.",
    "Took part in the maintenance window lifecycle: pre-upgrade backups, rollback plans and post-upgrade health checks (subscriber mapping, traffic classification, alarms).",
    "Supported out-of-band management and virtual appliance upgrades (NTP, policy retrieval, end-to-end service validation).",
    "Analyzed CPU, RAM, disk and throughput across systems; tuning recommendations were adopted in the next maintenance window.",
    "Built Selenium-based documentation automation, saving ~2 hours per week.",
    "Coordinated with senior network engineers across multiple carrier sites, communicating status and escalating risks proactively.",
  ]),
  exp("Contoso Software & Consulting Inc. (Example)", "Bursa, Turkey", "AI-Powered Full-Stack Developer Intern", "2026-02", "2026-04", [
    "Optimized REST APIs with caching and database indexing, reducing latency by ~35% under load.",
    "Raised automated test coverage from 30% to 75% across critical endpoints.",
    "Tuned a forecasting model with learning-rate scheduling, L2 regularization and cross-validation, improving directional accuracy by ~8 percentage points on production data.",
    "Built an SSR web application from scratch (Hono, Vite, Vue.js 3, Tailwind CSS) with a reusable component library, responsive grid and dark/light theming.",
  ]),
  { kind: "skill", data: { category: "Networking", items: ["TCP/IP", "LAN/WAN", "VLANs", "STP", "OSPF", "static routing", "NAT", "ACLs", "DHCP", "DNS", "NTP", "Wi-Fi", "IPv4 addressing", "SIP/RTP", "VoIP"] } },
  { kind: "skill", data: { category: "Telecom & DPI", items: ["Deep Packet Inspection (DPI)", "traffic classification", "policy enforcement", "carrier-grade platforms", "out-of-band management"] } },
  { kind: "skill", data: { category: "NOC & Operations", items: ["Incident management", "troubleshooting", "root cause analysis", "maintenance windows", "change management", "escalation", "fault tickets", "technical documentation"] } },
  { kind: "skill", data: { category: "Systems & Tools", items: ["Linux", "Bash", "Windows", "Wireshark", "Docker", "cloud storage", "SPF/DKIM/DMARC"] } },
  { kind: "skill", data: { category: "Automation", items: ["Python", "Selenium", "SQL"] } },
  { kind: "certificate", data: { name: "Network Associate (Example Cert)", issuer: "Example Academy", date: "2026-03" } },
  { kind: "certificate", data: { name: "SQL (Basic & Advanced)", issuer: "ExampleRank", date: "2025-11" } },
  { kind: "project", data: { name: "Call Quality Analyzer", tech: ["Python", "FastAPI", "Wireshark", "Docker"], description: "", bullets: ["Real-time VoIP monitoring tool that captures SIP signaling live or from capture files, parses SIP signaling (INVITE, BYE, ACK, status codes), correlates RTP streams per Call-ID and computes MOS, jitter and packet loss per call.", "Dockerized backend with WebSocket push and a live call dashboard."] } },
  { kind: "project", data: { name: "Forecast Hub – Market Forecasting", tech: ["FastAPI", "Node.js", "Next.js", "Linux"], description: "", bullets: ["Microservices-based forecasting platform running on Linux: FastAPI ML service, Node.js API gateway and Next.js frontend."] } },
  { kind: "project", data: { name: "Scan Classifier – Medical Imaging", tech: ["Python", "PyTorch", "CNN"], description: "", bullets: ["Medical imaging classifier (CNN with transfer learning) with saliency-map explanations."] } },
  { kind: "project", data: { name: "Kitchen Automation System", tech: ["Redis", "REST API"], description: "", bullets: ["Real-time platform for order processing, table/menu management and POS integration, with Redis caching."] } },
  { kind: "education", data: { school: "Example State University", location: "Bursa, Turkey", degree: "B.Sc. Computer Engineering", start: "2021-09", end: "2026-06", gpa: "", note: "" } },
  { kind: "language", data: { name: "Turkish", level: "Native" } },
  { kind: "language", data: { name: "English", level: "B2, Professional" } },
];
