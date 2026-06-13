# GeBIZ Tender Alert System

Automated system that scrapes GeBIZ (Singapore government procurement portal) every 2 hours, matches tenders against T3X's capabilities, and sends WhatsApp notifications for relevant opportunities.

## Features

- **Automated Scraping**: Scrapes GeBIZ every 2 hours using Playwright
- **Smart Matching**: Two-layer matching system (keyword + AI)
- **WhatsApp Alerts**: Instant notifications with tender details
- **Deduplication**: Prevents duplicate alerts using Supabase
- **24/7 Operation**: Runs continuously on EC2 with PM2

## Tech Stack

- **Scraper**: Playwright (headless Chromium)
- **Scheduler**: node-cron
- **AI Matcher**: Claude API (Haiku)
- **Database**: Supabase (PostgreSQL)
- **Notifications**: WhatsApp Cloud API
- **Hosting**: EC2 ap-southeast-1b
- **Process Manager**: PM2

## Installation

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd gebiz-alert
```

### 2. Install dependencies

```bash
npm install
npx playwright install chromium
```

### 3. Set up environment variables

```bash
cp .env.example .env
nano .env  # Fill in your credentials
```

### 4. Create Supabase table

Run this SQL in your Supabase SQL editor:

```sql
-- Table: tenders
CREATE TABLE tenders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_no          TEXT UNIQUE NOT NULL,
  title           TEXT NOT NULL,
  agency          TEXT,
  category        TEXT,
  closing_date    TEXT,
  url             TEXT,
  matched         BOOLEAN DEFAULT false,
  match_reason    TEXT,
  notified        BOOLEAN DEFAULT false,
  raw_data        JSONB,
  scraped_at      TIMESTAMPTZ DEFAULT NOW(),
  notified_at     TIMESTAMPTZ
);

-- Index for fast dedupe lookup
CREATE UNIQUE INDEX idx_tenders_ref_no ON tenders(ref_no);
```

## Usage

### Run once (test mode)

```bash
node index.js run
```

### Send test WhatsApp notification

```bash
node index.js test
```

### Start scheduler (runs every 2 hours)

```bash
node index.js schedule
# or simply
node index.js
```

## EC2 Deployment

### SSH into your EC2 instance

```bash
ssh -i your-key.pem ubuntu@YOUR_EC2_IP
```

### Install system dependencies

```bash
sudo apt-get update
sudo apt-get install -y libgbm-dev libasound2-dev
```

### Clone and install

```bash
cd /home/ubuntu
git clone <your-repo-url>
cd gebiz-alert
npm install
npx playwright install chromium
```

### Configure environment

```bash
cp .env.example .env
nano .env  # Fill in your values
```

### Start with PM2

```bash
pm2 start index.js --name gebiz-alert
pm2 save
pm2 startup
```

### View logs

```bash
pm2 logs gebiz-alert
```

### PM2 commands

```bash
pm2 list                # List all processes
pm2 restart gebiz-alert # Restart the app
pm2 stop gebiz-alert    # Stop the app
pm2 delete gebiz-alert  # Remove from PM2
```

## Project Structure

```
gebiz-alert/
├── src/
│   ├── scraper.js          # Playwright GeBIZ scraper
│   ├── matcher.js          # AI + keyword capability matcher
│   ├── notifier.js         # WhatsApp Cloud API sender
│   ├── db.js               # Supabase client + helpers
│   ├── scheduler.js        # node-cron job runner
│   └── logger.js           # Winston logger
├── config/
│   └── keywords.js         # T3X capability keywords list
├── logs/
│   └── app.log             # PM2 log output
├── .env                    # Secrets (not committed)
├── .env.example            # Template
├── index.js                # Entry point
├── package.json
├── plan.md                 # Project plan
└── README.md               # This file
```

## How It Works

1. **Scrape**: Playwright scrapes all open tenders from GeBIZ (handles pagination)
2. **Dedupe**: Checks Supabase for already seen tenders
3. **Match**: Two-layer matching:
   - Layer 1: Fast keyword scoring
   - Layer 2: Claude AI semantic matching
4. **Save**: Stores all tenders in Supabase
5. **Notify**: Sends WhatsApp alerts for matched tenders
6. **Repeat**: Runs every 2 hours via cron

## Configuration

### T3X Capability Keywords

Edit `config/keywords.js` to update matching keywords and threshold.

### Scrape Interval

Change `SCRAPE_INTERVAL_HOURS` in `.env` (default: 2 hours)

### Match Threshold

Adjust `MATCH_THRESHOLD` in `config/keywords.js` (default: 4)

## Monitoring

### View logs

```bash
pm2 logs gebiz-alert
```

### Check database stats

The system logs database statistics after each run:
- Total tenders scraped
- New tenders found
- Matched tenders
- Notifications sent

## Troubleshooting

### Scraper fails

- Check if GeBIZ website structure changed
- Verify Playwright chromium is installed
- Check network connectivity

### WhatsApp not sending

- Verify WhatsApp API credentials
- Check recipient number format (+65...)
- Review WhatsApp API logs

### Database errors

- Verify Supabase credentials
- Check if table exists
- Review Supabase logs

## Cost Estimate (Monthly)

| Item | Cost |
|------|------|
| EC2 (existing) | $0 |
| Supabase (free tier) | $0 |
| Claude Haiku API | ~$0.50-1.00 |
| WhatsApp Cloud API | $0 |
| **Total** | **~$1/month** |

## Future Enhancements

- [ ] Dashboard (Next.js UI)
- [ ] Telegram alerts
- [ ] Full tender detail scraper
- [ ] Auto-generate proposal outlines
- [ ] Email digest
- [ ] Productize as SaaS

## License

MIT

## Author

T3X (@ai_with_arunn)
