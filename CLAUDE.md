# GeBIZ Alert System - AI Context

This document provides context for future AI-assisted development.

## Project Purpose

Automated tender alert system for T3X that monitors Singapore government procurement portal (GeBIZ) and sends WhatsApp notifications when relevant IT/software tenders are posted.

## Architecture Overview

### Core Components

1. **Scraper** (`src/scraper.js`)
   - Uses Playwright headless browser
   - Handles JSF (JavaServer Faces) stateful pagination
   - Scrapes tender listings from GeBIZ
   - Implements retry logic with exponential backoff

2. **Database** (`src/db.js`)
   - Supabase PostgreSQL client
   - Dedupe logic to prevent duplicate alerts
   - Functions: isAlreadySeen, saveTender, markNotified, getUnnotified
   - Stores all tenders with match status

3. **Matcher** (`src/matcher.js`)
   - Two-layer matching system:
     - **Layer 1**: Fast keyword-based scoring (free)
     - **Layer 2**: Claude AI semantic matching (accurate)
   - Configurable threshold (default: 4)
   - Keywords defined in `config/keywords.js`

4. **Notifier** (`src/notifier.js`)
   - WhatsApp Cloud API integration
   - Formatted message template
   - Retry logic for failed notifications
   - Batch notification support

5. **Scheduler** (`src/scheduler.js`)
   - node-cron based scheduler
   - Runs every 2 hours (configurable)
   - Orchestrates entire pipeline: scrape → dedupe → match → notify
   - Logs detailed statistics

## Key Design Decisions

### Why Playwright?
- GeBIZ uses JSF (JavaServer Faces) which requires real browser execution
- Static scraping (requests/cheerio) won't work due to client-side rendering
- Playwright provides reliable headless Chromium automation

### Why Two-Layer Matching?
- Layer 1 (keywords) is fast and free, filters out obvious non-matches
- Layer 2 (Claude AI) provides semantic understanding for edge cases
- Saves API costs by only calling AI on candidates

### Why Supabase?
- Already in T3X tech stack
- Free tier sufficient for tender volume
- PostgreSQL with JSON support
- Easy backup and querying

## Database Schema

```sql
tenders {
  id: UUID (PK)
  ref_no: TEXT (UNIQUE) -- GeBIZ reference like "GeBIZ-2025-12345"
  title: TEXT
  agency: TEXT
  category: TEXT
  closing_date: TEXT
  url: TEXT
  matched: BOOLEAN -- Did it pass our filter?
  match_reason: TEXT -- Why it matched
  notified: BOOLEAN -- WhatsApp sent?
  raw_data: JSONB -- Full scraped data
  scraped_at: TIMESTAMPTZ
  notified_at: TIMESTAMPTZ
}
```

## Environment Variables

Required:
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_KEY` - Service role key
- `WHATSAPP_API_TOKEN` - Meta WhatsApp Cloud API token
- `WHATSAPP_PHONE_NUMBER_ID` - WhatsApp sender ID
- `WHATSAPP_RECIPIENT_NUMBER` - Alert recipient number

Optional:
- `ANTHROPIC_API_KEY` - Claude API key (for AI matching)
- `SCRAPE_INTERVAL_HOURS` - Cron interval (default: 2)
- `GEBIZ_BASE_URL` - GeBIZ base URL (default: https://www.gebiz.gov.sg)
- `LOG_LEVEL` - Winston log level (default: info)

## Pipeline Flow

```
Start
  ↓
Scrape GeBIZ (all pages)
  ↓
Filter new tenders (check DB)
  ↓
Match tenders (keywords + AI)
  ↓
Save to database
  ↓
Send WhatsApp notifications
  ↓
Mark as notified
  ↓
Log statistics
  ↓
End (wait for next cron)
```

## T3X Capabilities (Matching Keywords)

Categories:
- Software Development (web, mobile, APIs, portals)
- AI & Machine Learning (chatbots, NLP, computer vision)
- Automation & RPA (workflow automation, bots)
- IT Services (consultancy, cloud, system integration)
- IoT (sensors, smart building, connected devices)
- Data Analytics (BI, dashboards, pipelines)

## Common Issues & Solutions

### Issue: Scraper fails to load pages
- **Cause**: GeBIZ changed HTML structure or added anti-bot protection
- **Solution**: Inspect current GeBIZ HTML, update selectors in `extractTendersFromPage()`

### Issue: Too many/few matches
- **Cause**: Threshold too low/high
- **Solution**: Tune `MATCH_THRESHOLD` in `config/keywords.js`

### Issue: WhatsApp rate limiting
- **Cause**: Too many messages in short time
- **Solution**: Increase delay in `notifyTenders()` batch loop

### Issue: Playwright crashes on EC2
- **Cause**: Missing system dependencies
- **Solution**: Install `libgbm-dev` and `libasound2-dev`

## Testing

### Local testing
```bash
# Test scraper only
node -e "import('./src/scraper.js').then(m => m.scrapeWithRetry().then(console.log))"

# Test WhatsApp
node index.js test

# Run full pipeline once
node index.js run
```

### Production monitoring
```bash
# View PM2 logs
pm2 logs gebiz-alert

# Check database
# Query Supabase dashboard for recent tenders

# View log files
tail -f logs/app.log
```

## Code Style

- ES6 modules (import/export)
- Async/await for promises
- JSDoc comments for functions
- Winston for structured logging
- Emoji in logs for visibility

## Future Improvement Areas

1. **Detailed tender scraping**: Click into each tender to get full scope
2. **Dashboard**: Next.js app to view all tenders and stats
3. **Multi-recipient**: Support multiple WhatsApp numbers
4. **Telegram backup**: Fallback notification channel
5. **AI proposal generation**: Auto-draft proposal outline for matches
6. **Email digest**: Daily summary email
7. **Productization**: SaaS for other Singapore SMEs

## Debugging Tips

### Scraper not finding tenders
1. Run with headless: false to see browser
2. Take screenshots at each step
3. Check console logs for JS errors
4. Verify GeBIZ URL is accessible

### Matcher not catching tenders
1. Review `match_reason` in database
2. Check keyword coverage in `config/keywords.js`
3. Test specific tender with matchTender() directly
4. Review Claude API response

### Notifications not sending
1. Verify WhatsApp API token is valid
2. Check recipient number format (+65...)
3. Review WhatsApp API dashboard for errors
4. Test with `sendTestNotification()`

## Performance

- Average scrape time: 30-60s (depends on tender count)
- Average match time: 1-2s per tender (with AI)
- Average notification time: 500ms per message
- Total pipeline: 2-5 minutes for 50 tenders

## Security

- Never commit `.env` file
- Use service role key for Supabase (not anon key)
- Rotate WhatsApp API token periodically
- Run on EC2 with security groups configured
- Keep dependencies updated

## Maintenance

Weekly:
- Check PM2 logs for errors
- Review match quality (false positives/negatives)
- Monitor database growth

Monthly:
- Update dependencies (`npm update`)
- Review and tune keywords
- Check Supabase storage usage

## AI Assistant Instructions

When making changes:
1. Always read relevant files first
2. Maintain existing code style
3. Update this file if architecture changes
4. Add JSDoc comments to new functions
5. Test changes before committing
6. Update README.md if user-facing changes

When debugging:
1. Check logs first (`pm2 logs` or `logs/app.log`)
2. Test individual components in isolation
3. Verify environment variables
4. Check GeBIZ website for changes

When adding features:
1. Follow existing module pattern
2. Add error handling and retries
3. Log key events with Winston
4. Update documentation
5. Consider backwards compatibility
