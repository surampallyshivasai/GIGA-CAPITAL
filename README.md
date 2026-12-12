# GIGA Capital — Institutional Mutual Fund Look-Through & AI Portfolio Intelligence

[![React 19](https://img.shields.io/badge/React-19.0-61DAFB?style=flat&logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat&logo=typescript)](https://www.typescriptlang.org)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-CSS%20v4-38B2AC?style=flat&logo=tailwind-css)](https://tailwindcss.com)
[![Google Gemini 2.5 Flash](https://img.shields.io/badge/Google%20Gemini-2.5%20Flash-4285F4?style=flat&logo=google)](https://deepmind.google/technologies/gemini/)
[![AMFI India](https://img.shields.io/badge/AMFI%20India-Daily%20NAV%20Feeds-FF9933?style=flat)](https://www.amfiindia.com)
[![SEBI Compliant](https://img.shields.io/badge/SEBI-Monthly%20Disclosures-138808?style=flat)](https://www.sebi.gov.in)
[![Made by Shiva Sai Surampally](https://img.shields.io/badge/Author-Shiva%20Sai%20Surampally-0077B5?style=flat&logo=linkedin)](https://www.linkedin.com/in/shivasaisurampally/)

> **GIGA Capital** is an institutional-grade, real-time mutual fund look-through analyzer engineered specifically for Indian equities. It aggregates underlying holdings across 10 live Direct Growth mutual funds to identify hidden stock crowding, pairwise AMC overlap, sector/cap biases, and downside drawdown risks, augmented by a dedicated Google Gemini 2.5 Flash AI portfolio diagnostic engine.

---

## 🌟 Interactive Readme & Quick Highlights

- **Live In-App Interactive README:** Click the **"Interactive README & Guide"** button in the top navigation bar of the application to access:
  - **Live Math Sandbox:** Slide active fund counts and top-2 concentration to dynamically compute Herfindahl-Hirschman Index (HHI) and Effective Number of Stocks ($1/\text{HHI}$) in real time.
  - **Live Data Pipeline:** Interactive view of daily AMFI NAV schedules and SEBI monthly disclosure cycles.
  - **10-Fund Searchable Universe:** Filterable table across flexi-cap, large-cap, mid-cap, and small-cap schemes.
  - **Methodology & Mathematical Proofs:** Copyable quantitative formulas for stock look-through weights and pairwise overlap.
  - **Creator Profile:** Links to connect with creator Shiva Sai Surampally.

---

## 🏗️ System Architecture & Data Flow

```
+---------------------------------------------------------------------------------------+
|  AMFI Master NAV API (amfiindia.com)         SEBI AMC Monthly Disclosures (Groww Proxy)|
|  - Daily NAVs published ~9:00 PM IST         - 400+ equity holdings & portfolio dates  |
+--------------------------+------------------------------------------------------------+
                           |
                           v
            +------------------------------------+
            |   Express API Backend (:3000)      |
            |   - Memory LRU Cache (6 hrs)       |
            |   - Scheme Code Normalization      |
            |   - Robust Fallback Heuristics     |
            +------------------+-----------------+
                               |
               [ POST /api/portfolio/live ]
                               |
                               v
            +------------------------------------+
            |   Vite + React 19 Frontend Client  |
            |   - Weighted Look-Through Engine   |
            |   - Pairwise Overlap Matrix        |
            |   - HHI & Effective N Metrics      |
            |   - Interactive SIP XIRR Engine    |
            |   - LocalStorage State Sync        |
            +------------------+-----------------+
                               |
               [ POST /api/audit  /api/ask ]
                               |
                               v
            +------------------------------------+
            |   Google Gemini 2.5 Flash SDK      |
            |   - Institutional Health Score     |
            |   - Redundancy & Downside Audits   |
            |   - Natural Language Q&A Console   |
            +------------------------------------+
```

---

## 🧮 Quantitative Formulation & Methodology

### 1. Consolidated Stock Look-Through Weight
Given $N$ mutual funds where each fund $i$ has an active portfolio weight $W_i$ ($\sum W_i = 100\%$) and holds stock $s$ with weight $w_{i, s}$:

$$W(s) = \sum_{i=1}^{N} \left( W_i \times w_{i, s} \right)$$

### 2. Pairwise Mutual Fund Overlap Matrix
For two funds $A$ and $B$, the pairwise common stock overlap is computed as the sum of minimum overlapping weights across common stocks:

$$\text{Overlap}(A, B) = \sum_{s \in (A \cap B)} \min\left(w_{A, s},\; w_{B, s}\right)$$

### 3. Herfindahl-Hirschman Index (HHI) & Effective Number of Equities
To measure whether nominal stock count ($400+$ equities) translates into real diversification:

$$\text{HHI} = \sum_{s} \left( \frac{W(s)}{100} \right)^2$$

$$\text{Effective } N = \frac{1}{\text{HHI}}$$

If 5 stocks make up 35% of your basket, the Effective $N$ drops to ~70–100, proving that you do not hold 400 independent bets.

### 4. Active Share vs. Nifty 500 Benchmark
$$\text{Active Share} = \frac{1}{2} \sum_{s} \left| W_{\text{portfolio}}(s) - W_{\text{Nifty500}}(s) \right|$$

---

## 📊 The 10 Live Direct Growth Funds

| Scheme Code | Fund Name | AMC | Category | Primary Focus |
|:---:|:---|:---|:---|:---|
| **122639** | Parag Parikh Flexi Cap Fund | PPFAS | Flexi Cap | Quality Value + Global Diversification |
| **120828** | Quant Active Fund | Quant | Multi Cap | Dynamic VLRT Quantitative Allocation |
| **118834** | Mirae Asset Large Cap Fund | Mirae Asset | Large Cap | Bluechip Large-Cap Core Anchor |
| **118778** | Nippon India Small Cap Fund | Nippon Life | Small Cap | High Alpha Broad Small-Cap Basket |
| **118989** | HDFC Mid-Cap Opportunities Fund | HDFC AMC | Mid Cap | Long-Horizon Compounders |
| **120505** | ICICI Prudential Value Discovery | ICICI Pru | Value | Contrarian Value & Margin of Safety |
| **127042** | Motilal Oswal Midcap Fund | Motilal Oswal | Mid Cap | High-Growth QGLP Philosophy |
| **125354** | Axis Small Cap Fund | Axis AMC | Small Cap | Quality & Low-Debt Small Caps |
| **103175** | SBI Contra Fund | SBI Funds | Contra / Value | Macroeconomic Mean Reversion |
| **120716** | UTI Nifty 50 Index Fund | UTI AMC | Index / Large | Low-Cost Passive Benchmark Anchor |
| **147625** | NIFTY 500 TRI *(Benchmark)* | Benchmark | TRI Benchmark | Broad Indian Equities (Rf = 6.50%) |

---

## 🛠️ Key Analytical Views & Capabilities

1. **10-Fund Basket Deck:**
   - Active/Inactive toggles for instantly removing redundant funds.
   - Live weight sliders with automatic proportional normalization.
   - Scheme NAV cards with 1M, 3M, 6M, 1Y, and 3Y returns.
   - Individual fund holding inspector with custom SIP / Lump-sum XIRR calculator.

2. **Stock Look-Through View:**
   - Table of all 400+ distinct equities with total weight, market cap tier, sector, and number of funds holding the stock.
   - Search filter by ticker or company name.

3. **Sector & Cap Cuts:**
   - Bar and radial distributions across Financials, Technology, Consumer, Industrials, Healthcare, Energy, etc.
   - Large-Cap, Mid-Cap, Small-Cap, and Cash/Debt classification vs. SEBI mandate bands.

4. **Fund Overlap Matrix:**
   - Symmetrical heatmap matrix highlighting identical equity duplication.
   - Color-coded warning thresholds (Green < 20%, Yellow 20–35%, Red > 35%).

5. **Returns & Risk Metrics:**
   - Historical CAGR, Volatility ($\sigma$), Sharpe Ratio, Beta ($\beta$), and Maximum Drawdown calculated vs. Nifty 500 TRI.

6. **Stress Test Scenarios:**
   - Real-world simulation against 2020 COVID Crash (-38.4%), 2022 Global Rate Hike (-14.8%), and 2024 Midcap Drawdown.

7. **AI Portfolio Analyst (Google Gemini 2.5 Flash):**
   - Executive portfolio health rating (Optimal, Moderate, Stale, High Risk).
   - High-conviction AI recommendations for trimming overlap and optimizing risk-adjusted Sharpe.
   - Natural language conversational console for custom portfolio queries.

---

## 🚀 Local Development Setup

### Prerequisites
- Node.js 20+ installed
- npm or bun

### Installation
```bash
# Clone the repository
git clone https://github.com/shivasaisurampally/giga-capital.git
cd giga-capital

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Optional: GEMINI_API_KEY if testing custom Gemini endpoints locally

# Start development server
npm run dev
```

The application will be live at `http://localhost:3000`.

---

## 👤 Author & Credits

**Made by Shiva Sai Surampally**  
- **LinkedIn:** [https://www.linkedin.com/in/shivasaisurampally/](https://www.linkedin.com/in/shivasaisurampally/)
- **Email:** [shivasaisyrampally@gmail.com](mailto:shivasaisurampally@gmail.com)

---

## 📄 License
This project is open-source and intended for Indian mutual fund investors, wealth managers, and financial analysts. Official NAV data is sourced under fair-use from the Association of Mutual Funds in India (AMFI).
