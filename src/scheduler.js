import cron from 'node-cron';
import { scrapeWithRetry } from './scraper.js';
import { isAlreadySeen, saveTender, markNotified, getStats } from './db.js';
import { matchTenders } from './matcher.js';
import { notifyTenders } from './notifier.js';
import { logger } from './logger.js';

const SCRAPE_INTERVAL_HOURS = parseInt(process.env.SCRAPE_INTERVAL_HOURS || '2');

/**
 * Main scraping and notification pipeline
 */
export async function runPipeline() {
  const startTime = Date.now();
  logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  logger.info('🔍 Starting GeBIZ scraping pipeline...');
  logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  try {
    // Step 1: Scrape GeBIZ
    logger.info('📥 Step 1: Scraping GeBIZ...');
    const allTenders = await scrapeWithRetry();
    logger.info(`✅ Scraped ${allTenders.length} tenders`);

    if (allTenders.length === 0) {
      logger.warn('⚠️  No tenders found, ending pipeline');
      return;
    }

    // Step 2: Filter out already seen tenders (dedupe)
    logger.info('🔍 Step 2: Deduplicating tenders...');
    const newTenders = [];

    for (const tender of allTenders) {
      const seen = await isAlreadySeen(tender.ref_no);
      if (!seen) {
        newTenders.push(tender);
      }
    }

    logger.info(`✅ Found ${newTenders.length} new tenders (${allTenders.length - newTenders.length} duplicates)`);

    if (newTenders.length === 0) {
      logger.info('✅ No new tenders to process');
      return;
    }

    // Step 3: Match tenders against T3X capabilities
    logger.info('🎯 Step 3: Matching tenders...');
    const matchedTenders = await matchTenders(newTenders);
    logger.info(`✅ Matched ${matchedTenders.length}/${newTenders.length} tenders`);

    // Step 4: Save all tenders to database
    logger.info('💾 Step 4: Saving tenders to database...');

    // Save matched tenders
    for (const tender of matchedTenders) {
      await saveTender(tender);
    }

    // Save unmatched tenders (for record keeping)
    const unmatchedTenders = newTenders.filter(
      t => !matchedTenders.find(m => m.ref_no === t.ref_no)
    );

    for (const tender of unmatchedTenders) {
      await saveTender({
        ...tender,
        matched: false
      });
    }

    logger.info(`✅ Saved ${newTenders.length} tenders to database`);

    // Step 5: Send WhatsApp notifications
    if (matchedTenders.length > 0) {
      logger.info('📢 Step 5: Sending WhatsApp notifications...');
      const notificationResults = await notifyTenders(matchedTenders);

      // Mark successfully notified tenders
      for (const result of notificationResults) {
        if (result.success) {
          await markNotified(result.tender.ref_no);
        }
      }

      const successCount = notificationResults.filter(r => r.success).length;
      logger.info(`✅ Sent ${successCount}/${matchedTenders.length} notifications`);
    } else {
      logger.info('ℹ️  No matched tenders to notify');
    }

    // Step 6: Display statistics
    const stats = await getStats();
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);

    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    logger.info('📊 Pipeline Summary:');
    logger.info(`   Scraped: ${allTenders.length} tenders`);
    logger.info(`   New: ${newTenders.length} tenders`);
    logger.info(`   Matched: ${matchedTenders.length} tenders`);
    logger.info(`   Database Stats: ${stats.total} total, ${stats.matched} matched, ${stats.notified} notified`);
    logger.info(`   Execution time: ${elapsed}s`);
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  } catch (error) {
    logger.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    logger.error(`❌ Pipeline failed: ${error.message}`);
    logger.error(error.stack);
    logger.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    throw error;
  }
}

/**
 * Start the cron scheduler
 */
export function startScheduler() {
  // Cron pattern: every N hours
  // 0 */2 * * * = every 2 hours
  const cronPattern = `0 */${SCRAPE_INTERVAL_HOURS} * * *`;

  logger.info('🕐 Starting scheduler...');
  logger.info(`📅 Cron pattern: ${cronPattern} (every ${SCRAPE_INTERVAL_HOURS} hours)`);

  cron.schedule(cronPattern, async () => {
    logger.info(`⏰ Cron job triggered at ${new Date().toISOString()}`);
    await runPipeline();
  });

  logger.info('✅ Scheduler started successfully');
  logger.info(`⏰ Next run in ${SCRAPE_INTERVAL_HOURS} hours`);
}

/**
 * Run pipeline immediately (for testing or manual trigger)
 */
export async function runNow() {
  logger.info('🚀 Manual pipeline trigger');
  await runPipeline();
}
