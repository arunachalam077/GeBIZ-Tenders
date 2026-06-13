# GeBIZ Tender Alert System — Project Plan
### T3X Internal Tool | Built on EC2 ap-southeast-1b

---

## Overview

An automated system that scrapes GeBIZ (Singapore government procurement portal) every 2 hours, matches tenders against T3X's capabilities, deduplicates using Supabase, and fires a WhatsApp notification the moment a relevant tender is posted.

---

## Goals

- Never miss a relevant Singapore government tender
- Zero manual checking — fully automated
- WhatsApp alert with full tender details + direct link
- No duplicate alerts for the same tender
- Runs 24/7 on existing EC2 instance

---

## Tech Stack

| Layer | Tool | Reason |
|---|---|---|
| Scraper | Playwright (headless Chromium) | GeBIZ uses JSF — needs real browser |
| Scheduler | `node-cron` | Simple, runs in-process on EC2 |
| AI Matcher | Claude API (Haiku) | Smart keyword matching, not just regex |
| Dedupe Store | Supabase (PostgreSQL) | Already in T3X stack |
| Notifications | WhatsApp Cloud API | Already set up for T3X |
| Hosting | EC2 ap-southeast-1b (existing) | Same server as Sara/Hermes |
| Process Manager | PM2 | Keep alive 24/7, auto-restart |

---

## Folder Structure

```
gebiz-alert/
├── src/
│   ├── scraper.js          # Playwright GeBIZ scraper
│   ├── matcher.js          # AI + keyword capability matcher
│   ├── notifier.js         # WhatsApp Cloud API sender
│   ├── db.js               # Supabase client + helpers
│   └── scheduler.js        # node-cron job runner
├── config/
│   └── keywords.js         # T3X capability keywords list
├── logs/
│   └── app.log             # PM2 log output
├── .env                    # Secrets (not committed)
├── .env.example            # Template
├── index.js                # Entry point
├── package.json
├── PLAN.md                 # This file
└── CLAUDE.md               # AI context for future dev
```

---

## Environment Variables

```bash
# WhatsApp Cloud API
WHATSAPP_API_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_RECIPIENT_NUMBER=+6591234567   # Your number

# Supabase
SUPABASE_URL=
SUPABASE_SERVICE_KEY=

# Claude API (optional — for AI matching)
ANTHROPIC_API_KEY=

# Scraper Config
SCRAPE_INTERVAL_HOURS=2
GEBIZ_BASE_URL=https://www.gebiz.gov.sg
```

---

## Supabase Schema

```sql
-- Table: tenders
CREATE TABLE tenders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_no          TEXT UNIQUE NOT NULL,       -- GeBIZ reference number
  title           TEXT NOT NULL,
  agency          TEXT,
  category        TEXT,
  closing_date    TEXT,
  url             TEXT,
  matched         BOOLEAN DEFAULT false,      -- Did it pass our filter?
  match_reason    TEXT,                       -- Why it matched
  notified        BOOLEAN DEFAULT false,      -- WhatsApp sent?
  raw_data        JSONB,                      -- Full scraped row
  scraped_at      TIMESTAMPTZ DEFAULT NOW(),
  notified_at     TIMESTAMPTZ
);

-- Index for fast dedupe lookup
CREATE UNIQUE INDEX idx_tenders_ref_no ON tenders(ref_no);
```

---

## T3X Capability Keywords

```javascript
// config/keywords.js

const T3X_KEYWORDS = {

  // Software Development
  software: [
    'software development', 'web development', 'web application',
    'mobile application', 'app development', 'portal development',
    'system development', 'custom development', 'full stack',
    'frontend', 'backend', 'API development', 'microservices'
  ],

  // AI & Machine Learning
  ai: [
    'artificial intelligence', 'machine learning', 'deep learning',
    'AI solution', 'chatbot', 'virtual assistant', 'NLP',
    'natural language processing', 'computer vision', 'predictive analytics',
    'generative AI', 'large language model', 'LLM', 'GenAI'
  ],

  // Automation & RPA
  automation: [
    'robotic process automation', 'RPA', 'workflow automation',
    'process automation', 'intelligent automation', 'digital transformation',
    'automation solution', 'bot development'
  ],

  // IT Services
  it: [
    'IT consultancy', 'IT services', 'IT solution', 'cloud migration',
    'cloud computing', 'AWS', 'Azure', 'system integration',
    'IT infrastructure', 'managed services', 'IT support'
  ],

  // IoT
  iot: [
    'Internet of Things', 'IoT', 'sensor', 'smart building',
    'smart facility', 'remote monitoring', 'connected devices'
  ],

  // Data
  data: [
    'data analytics', 'data engineering', 'data pipeline',
    'business intelligence', 'dashboard', 'data visualisation',
    'data visualization', 'reporting system', 'data management'
  ]

};

// Minimum score to trigger alert (out of 10)
const MATCH_THRESHOLD = 4;

module.exports = { T3X_KEYWORDS, MATCH_THRESHOLD };
```

---

## Core Modules

### 1. Scraper (`src/scraper.js`)

**What it does:**
- Launches headless Chromium via Playwright
- Navigates to GeBIZ open opportunities listing
- Handles JSF stateful pagination — clicks through ALL pages
- Extracts: ref_no, title, agency, category, closing_date, detail_url
- Returns array of tender objects

**Key considerations:**
- JSF needs `waitUntil: 'networkidle'` — slow but required
- Add 1.5s delay between page clicks to avoid rate limit
- User-agent spoofing to avoid bot detection
- Retry logic: 3 attempts per page before giving up

```
Flow:
  Launch browser
      ↓
  Go to BOListing.xhtml
      ↓
  Extract all rows on page
      ↓
  Click "Next Page" if exists
      ↓  (repeat until last page)
  Close browser
      ↓
  Return tenders[]
```

---

### 2. Matcher (`src/matcher.js`)

**Two-layer matching:**

**Layer 1 — Fast keyword match** (runs first, free):
- Loop through `T3X_KEYWORDS` config
- Score each tender: +2 per category hit, +1 per keyword hit
- If score >= threshold → pass to Layer 2

**Layer 2 — Claude AI match** (only on candidates from Layer 1):
- Send tender title + description to Claude Haiku
- Ask: "Does this tender match a Singapore IT company that does: software dev, AI, RPA, IoT, web apps, chatbots?"
- Returns: `{ matched: bool, score: 1-10, reason: string }`
- More accurate — catches edge cases like "Digital Services" or "Smart Nation"

**Why two layers?**
- Layer 1 cuts the noise fast (free)
- Layer 2 makes the final call accurately (costs ~$0.001 per tender)

---

### 3. Database (`src/db.js`)

**Functions:**
- `isAlreadySeen(ref_no)` → bool (check if tender exists in DB)
- `saveTender(tender)` → insert new row
- `markNotified(ref_no)` → update notified = true
- `getUnnotified()` → get matched but un-notified tenders (recovery)

---

### 4. Notifier (`src/notifier.js`)

**WhatsApp message format:**

```
🚨 *New GeBIZ Tender Match!*

📋 *Ref:* GeBIZ-2025-XXXXX
🏢 *Agency:* Ministry of Health
📌 *Title:* Development of AI-Powered Patient Portal
🏷️ *Category:* IT & Telecommunications
📅 *Closing:* 15 Jul 2025
🎯 *Match Reason:* AI solution + web development + portal development

🔗 View Tender:
https://www.gebiz.gov.sg/...

_Sent by T3X GeBIZ Alert Bot_
```

---

### 5. Scheduler (`src/scheduler.js`)

```javascript
// Runs every 2 hours
cron.schedule('0 */2 * * *', async () => {
  logger.info('🔍 Starting GeBIZ scrape...');
  
  const tenders = await scrape();           // Step 1: Scrape
  const newOnes = await dedupe(tenders);    // Step 2: Filter seen
  const matched = await match(newOnes);     // Step 3: AI match
  await notify(matched);                    // Step 4: WhatsApp
  
  logger.info(`✅ Done. Scraped: ${tenders.length} | New: ${newOnes.length} | Matched: ${matched.length}`);
});
```

---

## Build Phases

### Phase 1 — Core Scraper (Day 1 Morning) ⏱ 2hrs
- [ ] Init Node.js project
- [ ] Install Playwright, Supabase client, node-cron, axios
- [ ] Build `scraper.js` — extract all tender listings with pagination
- [ ] Test: dump raw JSON, verify all fields present
- [ ] Handle errors: timeout, no results, site down

### Phase 2 — Supabase Dedupe (Day 1 Afternoon) ⏱ 1hr
- [ ] Create `tenders` table in Supabase
- [ ] Build `db.js` — isAlreadySeen, saveTender, markNotified
- [ ] Test: run scraper twice, confirm no duplicates

### Phase 3 — Keyword + AI Matcher (Day 1 Afternoon) ⏱ 1.5hrs
- [ ] Build keyword scorer in `matcher.js`
- [ ] Integrate Claude Haiku for AI validation
- [ ] Tune `MATCH_THRESHOLD` — test against 20 sample tenders
- [ ] Log match reasons for debugging

### Phase 4 — WhatsApp Notifier (Day 1 Evening) ⏱ 1hr
- [ ] Build `notifier.js` with Cloud API
- [ ] Format message template
- [ ] Test: send a sample WhatsApp to your number
- [ ] Add retry (3x) if WhatsApp API fails

### Phase 5 — Scheduler + Integration (Day 1 Evening) ⏱ 1hr
- [ ] Wire all modules in `scheduler.js`
- [ ] Test full pipeline end-to-end
- [ ] Add `index.js` entry point
- [ ] Test: mock a "new tender" and verify WhatsApp fires

### Phase 6 — EC2 Deploy (Day 2 Morning) ⏱ 30min
- [ ] SSH into EC2
- [ ] `git clone` or `scp` project
- [ ] `npm install && npx playwright install chromium`
- [ ] Set `.env` values
- [ ] `pm2 start index.js --name gebiz-alert`
- [ ] `pm2 save && pm2 startup`
- [ ] Verify first cron run fires correctly

---

## EC2 Deploy Commands

```bash
# SSH in
ssh -i your-key.pem ubuntu@YOUR_EC2_IP

# Install deps (if not already)
sudo apt-get install -y libgbm-dev libasound2-dev

# Clone project
cd /home/ubuntu
git clone https://github.com/your-repo/gebiz-alert.git
cd gebiz-alert

# Install
npm install
npx playwright install chromium

# Set env
cp .env.example .env
nano .env   # fill in your values

# Start with PM2
pm2 start index.js --name gebiz-alert
pm2 save
pm2 startup

# Check logs
pm2 logs gebiz-alert
```

---

## Estimated Costs (Monthly)

| Item | Cost |
|---|---|
| EC2 (existing) | $0 (already running) |
| Supabase (existing) | $0 (free tier) |
| Claude Haiku (AI matching) | ~$0.50–1.00/month |
| WhatsApp Cloud API (1000 free msgs) | $0 |
| **Total** | **~$1/month** |

---

## Future Enhancements (v2)

- [ ] **Dashboard** — Next.js UI showing all scraped + matched tenders
- [ ] **Telegram alert** as backup to WhatsApp
- [ ] **Tender detail scraper** — click into each tender for full scope of work
- [ ] **Auto-generate proposal outline** using Claude when tender matches
- [ ] **Email digest** — daily summary of all matched tenders
- [ ] **Productize as T3X SaaS** — sell GeBIZ alerts to other Singapore SMEs ($49/month)

---

## Files to Create Tomorrow

```
index.js
src/scraper.js
src/matcher.js
src/notifier.js
src/db.js
src/scheduler.js
config/keywords.js
.env.example
package.json
README.md
CLAUDE.md
```

---

## Definition of Done ✅

- [ ] Scraper pulls all open tenders from GeBIZ (paginated)
- [ ] No duplicate alerts for same tender ref_no
- [ ] Only relevant IT/AI/software tenders trigger alert
- [ ] WhatsApp message received within 2 hours of tender posting
- [ ] Running 24/7 on EC2 via PM2 with auto-restart
- [ ] Logs visible via `pm2 logs`

---

*Plan prepared: June 2026 | T3X Internal Tool | @ai_with_arunn*