# GeBIZ Alert System - Quick Start Guide

## 🚀 5-Minute Setup (Local Testing)

### 1. Install Dependencies

```bash
npm install
npx playwright install chromium
```

### 2. Configure Environment

```bash
cp .env.example .env
nano .env  # or use your favorite editor
```

Fill in these required variables:
- `SUPABASE_URL` - Get from Supabase project settings
- `SUPABASE_SERVICE_KEY` - Get from Supabase API settings (service_role key)
- `WHATSAPP_API_TOKEN` - Get from Meta Developer Console
- `WHATSAPP_PHONE_NUMBER_ID` - Get from WhatsApp Business API
- `WHATSAPP_RECIPIENT_NUMBER` - Your phone number (e.g., +6591234567)
- `ANTHROPIC_API_KEY` - Get from console.anthropic.com (optional)

### 3. Set Up Database

1. Go to your Supabase project
2. Click "SQL Editor"
3. Copy contents of `supabase-schema.sql`
4. Run the SQL

### 4. Test the System

```bash
# Test WhatsApp notification
node index.js test

# Run scraper once (dry run)
node index.js run
```

### 5. Start the Scheduler

```bash
node index.js
```

That's it! The system will now scrape GeBIZ every 2 hours.

---

## 🔧 EC2 Production Deployment

### Prerequisites
- EC2 instance running (Ubuntu recommended)
- Node.js 18+ installed
- Git installed

### One-Command Deploy

```bash
# SSH into EC2
ssh -i your-key.pem ubuntu@YOUR_EC2_IP

# Clone repo
git clone <your-repo-url>
cd gebiz-alert

# Run deployment script
./deploy-ec2.sh
```

The script will:
1. Install system dependencies
2. Install Node packages
3. Install Playwright chromium
4. Create .env file (you'll need to edit it)
5. Test configuration
6. Set up PM2
7. Start the service

### Manual Deploy (Alternative)

```bash
# 1. Install system dependencies
sudo apt-get update
sudo apt-get install -y libgbm-dev libasound2-dev

# 2. Install Node packages
npm install
npx playwright install chromium

# 3. Configure
cp .env.example .env
nano .env

# 4. Test
node index.js test

# 5. Start with PM2
pm2 start index.js --name gebiz-alert
pm2 save
pm2 startup
```

---

## 📋 Daily Operations

### View Logs
```bash
pm2 logs gebiz-alert
# or
tail -f logs/app.log
```

### Check Status
```bash
pm2 list
pm2 show gebiz-alert
```

### Restart Service
```bash
pm2 restart gebiz-alert
```

### Run Manual Scrape
```bash
pm2 stop gebiz-alert
node index.js run
pm2 start gebiz-alert
```

---

## 🎯 Getting API Credentials

### Supabase
1. Go to https://supabase.com
2. Create a new project
3. Go to Settings → API
4. Copy "URL" and "service_role" key

### WhatsApp Cloud API
1. Go to https://developers.facebook.com
2. Create an app
3. Add "WhatsApp" product
4. Get phone number ID and access token
5. Add your number to test recipients

### Claude API (Optional)
1. Go to https://console.anthropic.com
2. Create API key
3. Add to .env as ANTHROPIC_API_KEY

---

## 🔍 Troubleshooting

### "Missing environment variables"
→ Check your .env file has all required variables

### "Playwright chromium not found"
→ Run `npx playwright install chromium`

### "WhatsApp API error"
→ Verify token and phone number ID are correct

### "Scraper timeout"
→ GeBIZ might be slow, increase timeout in scraper.js

### "No tenders found"
→ Check if GeBIZ website structure changed

---

## 📊 Understanding the Output

After each scrape, you'll see:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📊 Pipeline Summary:
   Scraped: 45 tenders
   New: 12 tenders
   Matched: 3 tenders
   Database Stats: 127 total, 18 matched, 15 notified
   Execution time: 34.5s
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

- **Scraped**: Total tenders found on GeBIZ
- **New**: Tenders not seen before
- **Matched**: Tenders matching T3X capabilities
- **Database Stats**: Historical totals

---

## 🎨 Customization

### Change Scrape Frequency

Edit `.env`:
```bash
SCRAPE_INTERVAL_HOURS=4  # Scrape every 4 hours
```

### Adjust Match Sensitivity

Edit `config/keywords.js`:
```javascript
const MATCH_THRESHOLD = 6;  // Higher = more strict
```

### Add More Keywords

Edit `config/keywords.js`:
```javascript
software: [
  'software development',
  'your new keyword here',
  // ...
]
```

---

## 📈 Monitoring

### Database Queries

```sql
-- Recent matches
SELECT * FROM tenders
WHERE matched = true
ORDER BY scraped_at DESC
LIMIT 10;

-- Pending notifications
SELECT * FROM pending_notifications;

-- Statistics
SELECT * FROM tender_statistics;
```

### PM2 Monitoring

```bash
pm2 monit  # Interactive monitoring
pm2 show gebiz-alert  # Detailed info
```

---

## 🛟 Support

Check these files for help:
- `README.md` - Full documentation
- `CLAUDE.md` - AI development context
- `plan.md` - Original project plan

For issues, check logs first:
```bash
pm2 logs gebiz-alert --lines 100
```

---

**Built by T3X (@ai_with_arunn)**
