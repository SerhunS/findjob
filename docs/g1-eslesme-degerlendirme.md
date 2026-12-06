# G1: eşleşme raporu — gerçek ilan değerlendirmesi

Üretici: `web/lib/real-jobs-eval.test.ts` (test her çalıştığında yeniden yazar). Girdi: `web/lib/fixtures/real-jobs-g1.json` (20 gerçek ilan).
Etiketler `labeledBy: model-draft`: ilan metninden kural A–B'ye göre elle yazıldı, **gözden geçirilmeli**. Etiketler çıktıya uydurulmadı; yanlış bulduğunuz etiketi fixture'da düzeltin, test ve bu tablo güncellenir.

**Genel (mikro ortalama): precision 97% (86/89), recall 99% (86/87)** · hedef: precision ≥ 90%, recall ≥ 80%.
Doğru bulunanların gerekli/tercih tarafı doğru olanı: 86/86.

G = gerekli, T = tercih edilen. Beklenen: etiket; Bulunan: çıkarıcı çıktısı. Precision = bulunanın doğru oranı, recall = beklenenin bulunma oranı (aynı ilan için gerekli+tercih birlikte).

| İlan | Kaynak | Beklenen | Bulunan | Precision | Recall | Fark |
|---|---|---|---|---|---|---|
| Software Engineering Intern, Frontend (Summer 2027) | ashby:notion | React (G), TypeScript (G) | React (G), TypeScript (G) | 100% | 100% | — |
| Senior DevSecOps Engineer | ashby:ashby | DevSecOps (G), CI/CD (G), Artificial Intelligence (G) | DevSecOps (G), CI/CD (G), Supply Chain (G), Artificial Intelligence (G) | 75% | 100% | fazla: Supply Chain |
| Security Engineer, Detection and Response | ashby:notion | Incident Response (G), Threat Hunting (G), SQL (G), Python (G), AWS (G), GCP (G), Azure (G), SIEM (G), Endpoint Security (G), Kubernetes (T), Threat Intelligence (T), Malware Analysis (T), Digital Forensics (T), LLM (T), Artificial Intelligence (T), Git (T) | Incident Response (G), Threat Hunting (G), SQL (G), Python (G), AWS (G), GCP (G), Azure (G), SIEM (G), Endpoint Security (G), Git (T), LLM (T), Artificial Intelligence (T), Kubernetes (T), Threat Intelligence (T), Malware Analysis (T), Digital Forensics (T) | 100% | 100% | — |
| Manager I, Engineering - Anomaly Detection | greenhouse:datadog | System Design (G), Artificial Intelligence (G), Machine Learning (G), Java (G), Python (G), Go (G), Flink (T), Kafka (T) | System Design (G), Artificial Intelligence (G), Machine Learning (G), Java (G), Python (G), Go (G), Flink (T), Kafka (T) | 100% | 100% | — |
| Hardware Systems Engineer | greenhouse:cloudflare | Bash (G), Python (G), Linux (G), Firmware (G), ARM (T), Troubleshooting (T), Monitoring (T), Prometheus (T), Grafana (T), Git (T), Bitbucket (T), JIRA (T) | Bash (G), Python (G), Linux (G), Firmware (G), Troubleshooting (T), Monitoring (T), Prometheus (T), Grafana (T), Git (T), Bitbucket (T), JIRA (T) | 100% | 92% | eksik: ARM |
| Sr. Delivery Solutions Architect | greenhouse:databricks | Python (G), SQL (G), Scala (G), Artificial Intelligence (G), Technical Analysis (G), Project Management (G), Requirements Analysis (G), Technical Sales (G) | Artificial Intelligence (G), Python (G), SQL (G), Scala (G), Technical Sales (G), Technical Analysis (G), Project Management (G), Requirements Analysis (G) | 100% | 100% | — |
| Model Operations Lead, AI Gateway | greenhouse:cloudflare | — | Artificial Intelligence (G) | 0% | — | fazla: Artificial Intelligence |
| Staff Software Engineer, iOS Platform | greenhouse:airbnb | Go (G), Ruby (G), iOS (G), Swift (G), Artificial Intelligence (G) | iOS (G), Go (G), Ruby (G), Artificial Intelligence (G), Swift (G) | 100% | 100% | — |
| Gıda Mühendisi | kariyer.net | Food Engineering (G), Quality Control (G), Microsoft Office (G) | Food Engineering (G), Quality Control (G), Microsoft Office (G) | 100% | 100% | — |
| Kalite Mühendisi | kariyer.net | ISO 9001 (G), Statistical Process Control (G), FMEA (G), Technical Drawing (G), GD&T (G), Instrumentation (G), Lean Manufacturing (G), Kaizen (G), 5S (G) | ISO 9001 (G), Statistical Process Control (G), FMEA (G), Technical Drawing (G), GD&T (G), Instrumentation (G), Lean Manufacturing (G), Kaizen (G), 5S (G) | 100% | 100% | — |
| Orman Endüstri Mühendisi / Vardiya Mühendisi | kariyer.net | Microsoft Office (G) | Microsoft Office (G) | 100% | 100% | — |
| Kaplama ve Boya Mühendisi | kariyer.net | Technical Drawing (G), Maintenance (G), Occupational Safety (G), Microsoft Office (G), ERP (G) | Technical Drawing (G), Maintenance (G), Occupational Safety (G), Microsoft Office (G), ERP (G) | 100% | 100% | — |
| Teklif ve Çözüm Tasarımı Mühendisi | kariyer.net | Microsoft Office (G), AutoCAD (G), Logistics (T) | Technical Analysis (G), Microsoft Office (G), AutoCAD (G), Logistics (T) | 75% | 100% | fazla: Technical Analysis |
| SAP Ana Veri Uzman Yardımcısı | kariyer.net | SAP (G), Excel (G) | SAP (G), Excel (G) | 100% | 100% | — |
| Planlama Mühendisi | kariyer.net | MS Project (G), Microsoft Office (G), Construction Management (G) | MS Project (G), Microsoft Office (G), Construction Management (G) | 100% | 100% | — |
| Üretim Mühendisi | kariyer.net | ERP (G), Production Planning (G) | ERP (G), Production Planning (G) | 100% | 100% | — |
| Forward Deployed Software Engineer - US Government | lever:palantir | — | — | — | — | — |
| Senior Software Engineer - Autonomous Systems | lever:palantir | Autonomous Systems (G) | Autonomous Systems (G) | 100% | 100% | — |
| Forward Deployed Software Engineer, New Grad - US Government | lever:palantir | — | — | — | — | — |
| Yazılım Stajyeri | kariyer.net | JavaScript (T), SQL (T), Android (T), iOS (T) | JavaScript (T), SQL (T), Android (T), iOS (T) | 100% | 100% | — |
