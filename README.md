<div align="center">

# GIGA Capital
### Institutional Indian Mutual Fund Look-Through & AI Portfolio Intelligence

[![React 19](https://img.shields.io/badge/React-19.0.1-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript 7](https://img.shields.io/badge/TypeScript-7.0.2-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite 8](https://img.shields.io/badge/Vite-8.3.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
[![Gemini 3.5 Flash Lite](https://img.shields.io/badge/Gemini-3.5_Flash_Lite-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![AMFI Live NAVs](https://img.shields.io/badge/AMFI_India-Live_NAVs-FF9933?style=for-the-badge)](https://api.mfapi.in/)
[![SEBI Monthly Holdings](https://img.shields.io/badge/SEBI-Monthly_Disclosures-138808?style=for-the-badge)](https://www.sebi.gov.in/)

**Live App:** [Open Development App](https://ais-dev-7cxuv3bvwzdqya5cs6fds6-343086970881.asia-east1.run.app) · **Author:** [Shiva Sai Surampally](https://www.linkedin.com/in/shivasaisurampally/)

</div>

---

> **Why GIGA Capital?**  
> Holding 8–10 Indian mutual funds often creates **illusionary diversification** — multiple schemes quietly hold the same HDFC Bank, ICICI Bank, Reliance, and Infosys positions, inflating hidden concentration and double-charging expense ratios. **GIGA Capital** decomposes **10 live Direct Growth Indian mutual funds** against the **Nifty 500 TRI benchmark** using real daily AMFI NAVs and monthly SEBI portfolio disclosures, then pairs exact quantitative look-through math with a **Gemini 3.5 Flash Lite** AI Portfolio Analyst.

---

## 🧭 Quick Navigation

| Section | What You'll Find |
| :--- | :--- |
| [✨ Core Capabilities](#-core-capabilities) | The 10-Fund Basket, KPI Strip, and all 6 analytical lenses |
| [🏗️ Live System Architecture](#%EF%B8%8F-live-system-architecture) | Mermaid topology covering AMFI, Groww/SEBI disclosures, Express, and Gemini |
| [📊 The 10-Fund India Registry](#-the-10-fund-india-registry) | Exact AMFI scheme codes, Groww slugs, categories, and Nifty 500 benchmark |
| [🧮 Quantitative Models (Expandable)](#-quantitative-models) | Look-through weights, Pairwise Overlap, HHI / Effective $N$, Active Share, & XIRR |
| [⚡ Stress Test Scenarios (Expandable)](#-stress-test-scenarios) | 6 historical & macro shock presets + custom sector/cap sliders |
| [🔌 Backend API Reference (Expandable)](#-backend-api-reference) | Exact Express endpoints, payloads, and caching behavior |
| [🚀 Local Setup & Troubleshooting](#-local-setup--troubleshooting) | Environment variables, scripts, and Free Tier rate-limit tips |
| [👤 Author & Credits](#-author--credits) | Connect with Shiva Sai Surampally |

---

## ✨ Core Capabilities

### 1. Live 10-Fund Basket & Interactive KPI Strip
- **Fund On/Off Toggles:** Instantly enable or disable any mutual fund to test portfolio consolidation without losing your baseline.
- **Dynamic Weight Sliders:** Re-balance target weights across active schemes with automatic 100% normalization.
- **Fund Inspector Modal:** Inspect all underlying equities for a single fund, paste custom SEBI/AMC monthly disclosures (AI-parsed via `/api/parse-holdings`), and log custom **SIP / Lump-Sum cashflows** to calculate real historical-NAV **XIRR**.
- **4-Card Executive KPI Strip:** Interactive scrubbable 3Y CAGR sparkline vs. Nifty 500, Active Share & Avg Pairwise Overlap gauges, Market-Cap breakdown bar, and Effective $N$ / Top-5 concentration metrics.

### 2. Six Dedicated Analytical Lenses
| Tab | Focus | Interactive Features |
| :--- | :--- | :--- |
| **1. Stock Look-Through** | Combined equity exposure | Aggregates 400+ stocks across active funds, searchable by ticker/name, shows fund count overlap, plus 1-click CSV export (`giga-capital-live-lookthrough.csv`). |
| **2. Sector & Cap Cuts** | Structural & cap tilts | Compares 10 SEBI sectors and Large / Mid / Small / Cash tiers directly against live **Nifty 500** benchmark weights with active delta indicators. |
| **3. Fund Overlap Matrix** | Redundancy detection | Symmetric pairwise heatmap measuring $\sum \min(w_A, w_B)$ across every fund pair, with quick fund toggles right inside the view. |
| **4. Returns & Risk** | Benchmark attribution | Interactive 1Y / 2Y / 3Y Growth, Drawdown, and Monthly Excess Alpha charts plus CAGR, Volatility ($\sigma$), Sharpe Ratio, Beta ($\beta$), Alpha, and Up/Down Capture. |
| **5. Stress Test** | Downside simulation | Models portfolio vs. benchmark shock across 6 macro crisis presets and real-time custom shock sliders. |
| **6. AI Portfolio Analyst** | Gemini 3.5 Flash Lite | Runs on-demand executive health audits (`concentrationAlerts`, `overlapRecommendations`, `rebalanceActions`) + conversational portfolio Q&A with formatted Markdown responses. |

---

## 🏗️ Live System Architecture

```mermaid
flowchart LR
    subgraph Feeds["1. Live Institutional Data Feeds"]
        AMFI["AMFI Master NAV API<br/>(api.mfapi.in/mf/:code)<br/>Daily NAVs & 37M Rolling Curve"]
        SEBI["SEBI Monthly Disclosures<br/>(Groww Scheme API)<br/>Holdings, AUM, TER & Dates"]
        CAPS["Live AMFI Cap Classification<br/>(Nifty 100 & Midcap 150 Constituents)"]
    end

    subgraph Server["2. Express Backend (:3000 · server.ts)"]
        CACHE["In-Memory Cache<br/>(4-Hour TTL · Bypass via force=true)"]
        NORM["Holdings Normalizer<br/>(Sector Mapping, Derivatives -> Cash/Debt)"]
        GEMINI["@google/genai v3.9.0<br/>Model: gemini-3.5-flash-lite<br/>(429 / 503 Resilient Handling)"]
    end

    subgraph Client["3. React 19 + Vite 8 Client"]
        STATE["LocalStorage Persistence<br/>(meridian_india_analyzer_v5)"]
        ENGINE["Look-Through Analytics Engine<br/>(HHI, Overlap, XIRR, Beta, Alpha, Sharpe)"]
        UI["6 Analysis Tabs + Fund Inspector"]
    end

    AMFI --> CACHE
    SEBI --> CACHE
    CAPS --> CACHE
    CACHE --> NORM
    NORM -->|"POST /api/portfolio/live"| ENGINE
    STATE <--> ENGINE
    ENGINE --> UI
    UI -->|"POST /api/analyze · /api/ask · /api/parse-holdings"| GEMINI
    GEMINI --> UI
```

---

## 📊 The 10-Fund India Registry

Configured in `src/data/fundsUniverse.ts` with equal default weights (`10%` each) and evaluated against the **Nifty 500 TRI** benchmark ($R_f = 6.50\%$):

| # | Code | Scheme Name | Category | AMFI Code |
| :---: | :---: | :--- | :--- | :---: |
| 1 | `PPFAS` | **Parag Parikh Flexi Cap Fund** (Direct Growth) | Flexi Cap | `122639` |
| 2 | `HDFCF` | **HDFC Flexi Cap Fund** (Direct Growth) | Flexi Cap | `118955` |
| 3 | `ICICB` | **ICICI Prudential Large Cap (Bluechip) Fund** (Direct Growth) | Large Cap | `120586` |
| 4 | `NIPPL` | **Nippon India Large Cap Fund** (Direct Growth) | Large Cap | `118632` |
| 5 | `MOTIL` | **Motilal Oswal Midcap Fund** (Direct Growth) | Mid Cap | `127042` |
| 6 | `HDFCM` | **HDFC Mid Cap Fund** (Direct Growth) | Mid Cap | `118989` |
| 7 | `TRUST` | **TRUSTMF Small Cap Fund** (Direct Growth) | Small Cap | `152939` |
| 8 | `SBISM` | **SBI Small Cap Fund** (Direct Growth) | Small Cap | `125497` |
| 9 | `QUANT` | **Quant ELSS Tax Saver Fund** (Direct Growth) | ELSS | `120847` |
| 10 | `HDFCB` | **HDFC Balanced Advantage Fund** (Direct Growth) | Dynamic Asset Allocation | `118968` |
| **BM** | `NIFTY500` | **Nifty 500 Index (MO Nifty 500 Direct)** *(Benchmark)* | Broad Market TRI | `147625` |

> **How Market-Cap Tiers Are Classified:** Rather than using static hardcoded labels, `server.ts` dynamically resolves Large Cap (`Nifty 100`) and Mid Cap (`Nifty Midcap 150`) constituent lists from live index holdings, classifies remaining Indian equities as Small Cap, treats global mega-caps (e.g., Alphabet, Microsoft, Amazon, Meta) as Large Cap, and groups TREPS, G-Secs, REITs, and arbitrage derivatives into `Cash, Debt & Hedges`.

---

## 🧮 Quantitative Models

<details>
<summary><b>📐 Click to expand exact formulas used in the look-through engine (src/utils/analytics.ts)</b></summary>

<br/>

1. **Consolidated Stock Look-Through Weight**  
   For $N$ active funds with normalized allocation weights $W_i$ ($\sum W_i = 100\%$) and underlying stock holding weights $w_{i,s}$:
   $$W(s) = \sum_{i=1}^{N} \left( \frac{W_i}{100} \times w_{i, s} \right)$$

2. **Pairwise Mutual Fund Overlap**  
   Common equity overlap between Fund $A$ and Fund $B$:
   $$\text{Overlap}(A, B) = \sum_{s \in (A \cap B)} \min\left(w_{A, s},\; w_{B, s}\right)$$

3. **Herfindahl-Hirschman Index (HHI) & Effective Number of Stocks**  
   Measures real diversification beyond raw stock count:
   $$\text{HHI} = \sum_{s} \left( \frac{W(s)}{100} \right)^2 \qquad \text{Effective } N = \frac{1}{\text{HHI}}$$

4. **Active Share vs. Nifty 500 Benchmark**  
   $$\text{Active Share} = \frac{1}{2} \sum_{s} \left| W_{\text{portfolio}}(s) - W_{\text{Nifty500}}(s) \right|$$

5. **Personal XIRR Solver**  
   Uses hybrid **Newton-Raphson** + **Bisection fallback** across cashflow dates against live daily AMFI NAVs (`computeRealValueFromCashflows` & `calculateXIRR`).

</details>

---

## ⚡ Stress Test Scenarios

<details>
<summary><b>🛡️ Click to expand all 6 historical & macro shock presets (src/components/StressTestView.tsx)</b></summary>

<br/>

| Preset Scenario | Broad Market Shock | SMID Extra Spread | Sector Tilts |
| :--- | :---: | :---: | :--- |
| **Mid & Small-Cap Flush** | `-11%` | `-14%` | Industrials `-6%`, Financials `+2%`, Defensives `+4%` |
| **COVID Crash (Mar '20)** | `-32%` | `-8%` | Financials `-10%`, Industrials `-7%`, Tech `+6%`, Defensives `+12%` |
| **Rate Hike & IT Derating** | `-14%` | `-5%` | Tech `-16%`, Financials `+3%`, Defensives `+5%` |
| **Banking & Credit Crunch** | `-18%` | `-6%` | Financials `-16%`, Tech `+5%`, Defensives `+6%` |
| **Oil Spike ($110+) & INR Slide** | `-15%` | `-5%` | Tech `+14%` (export hedge), Industrials `-6%`, Financials `-4%` |
| **2008 Systemic Bear** | `-48%` | `-12%` | Industrials `-12%`, Financials `-10%`, Defensives `+14%` |

- `Mid Cap` holdings apply a `1.05x` beta multiplier + `0.75x` SMID spread; `Small Cap` applies `1.10x` + `1.0x` SMID spread; `Cash, Debt & Hedges` retain `+0.4%` positive carry.

</details>

---

## 🔌 Backend API Reference

<details>
<summary><b>📡 Click to inspect Express API routes (server.ts · Port 3000)</b></summary>

<br/>

| Method & Route | Purpose | Key Input / Output |
| :--- | :--- | :--- |
| `GET /api/health` | Health probe | Returns `{ ok: true }` |
| `POST /api/portfolio/live` | Fetch live NAVs & holdings | Accepts `{ funds, benchmark, force }`; returns 37-month rolling curves, daily NAVs, normalized holdings, AUM, TER, and benchmark weights (4h memory cache) |
| `POST /api/parse-holdings` | AI AMC factsheet parser | Accepts `{ rawText, fundName }`; returns structured `StockHolding[]` parsed with `gemini-3.5-flash-lite` |
| `POST /api/analyze` | AI Portfolio Health Audit | Accepts `{ portfolioSnapshot }`; returns structured JSON (`executiveSummary`, `portfolioHealthLabel`, `concentrationAlerts`, `overlapRecommendations`, `riskReturnVerdict`, `rebalanceActions`) |
| `POST /api/ask` | AI Conversational Q&A | Accepts `{ question, portfolioSnapshot, history }`; returns concise grounded answer (`{ answer }`) |

</details>

---

## 🚀 Local Setup & Troubleshooting

<details>
<summary><b>🛠️ Click for installation commands, tech stack, and API quota notes</b></summary>

<br/>

### Tech Stack
- **Frontend:** React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`, Tailwind CSS `4.3.3`, Motion `12.23.24`, Lucide Icons `0.546.0`
- **Backend:** Node.js, Express `4.21.2`, `tsx` `4.21.0`, `@google/genai` `3.9.0` (`gemini-3.5-flash-lite`)

### Run Locally
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Add your Gemini API key in .env (GEMINI_API_KEY="...")

# 3. Start full-stack dev server (Express + Vite middleware on port 3000)
npm run dev

# Optional: Type-check & production build
npm run lint
npm run build
```

### AI Quota & Error Handling
- **Model Selection:** The backend uses **`gemini-3.5-flash-lite`** (Free Tier friendly, high daily request quota) for all AI features and triggers `/api/analyze` **on-demand** only when you open the **AI Portfolio Analyst** tab rather than on every page refresh.
- **Rate Limits (`429`) / High Demand (`503`):** If you hit daily Free Tier limits or temporary high demand, attach a billing-enabled key in **Settings > Secrets** (`GEMINI_API_KEY`) or retry after a short pause.

</details>

---

## 👤 Author & Credits

<div align="center">

**Made by Shiva Sai Surampally**

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Shiva_Sai_Surampally-0077B5?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/shivasaisurampally/)
[![Email](https://img.shields.io/badge/Email-shivasaigadwal%40gmail.com-EA4335?style=for-the-badge&logo=gmail&logoColor=white)](mailto:shivasaigadwal@gmail.com)

<sub>Official mutual fund NAV history sourced from AMFI India via MFAPI; monthly portfolio disclosures &amp; cap reference constituents sourced from live Groww scheme disclosures. Intended for analytical and educational portfolio research.</sub>

</div>
