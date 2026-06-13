#!/usr/bin/env node

import 'dotenv/config';
import { startScheduler, runNow } from './src/scheduler.js';
import { logger } from './src/logger.js';
import { sendTestNotification } from './src/notifier.js';

// ASCII Art Banner
const banner = `
╔═══════════════════════════════════════════════════╗
║                                                   ║
║     GeBIZ Tender Alert System                    ║
║     T3X Internal Tool                            ║
║                                                   ║
╚═══════════════════════════════════════════════════╝
`;

console.log(banner);

// Parse command line arguments
const args = process.argv.slice(2);
const command = args[0];

async function main() {
  try {
    // Validate environment variables
    const requiredEnvVars = [
      'SUPABASE_URL',
      'SUPABASE_SERVICE_KEY',
      'WHATSAPP_API_TOKEN',
      'WHATSAPP_PHONE_NUMBER_ID',
      'WHATSAPP_RECIPIENT_NUMBER'
    ];

    const missingEnvVars = requiredEnvVars.filter(varName => !process.env[varName]);

    if (missingEnvVars.length > 0) {
      logger.error('❌ Missing required environment variables:');
      missingEnvVars.forEach(varName => logger.error(`   - ${varName}`));
      logger.error('\nPlease check your .env file');
      process.exit(1);
    }

    logger.info('✅ Environment variables validated');

    // Handle commands
    switch (command) {
      case 'test':
        logger.info('🧪 Running test notification...');
        await sendTestNotification();
        logger.info('✅ Test notification sent successfully');
        process.exit(0);
        break;

      case 'run':
        logger.info('🚀 Running pipeline once...');
        await runNow();
        logger.info('✅ Pipeline completed');
        process.exit(0);
        break;

      case 'schedule':
      case undefined:
        logger.info('🕐 Starting in scheduler mode...');

        // Run once immediately on startup
        logger.info('🚀 Running initial scrape...');
        await runNow();

        // Then start the scheduler
        startScheduler();

        logger.info('✅ System running. Press Ctrl+C to stop.');
        break;

      default:
        console.log(`
Usage:
  node index.js              Start scheduler (runs every 2 hours)
  node index.js schedule     Start scheduler (runs every 2 hours)
  node index.js run          Run pipeline once and exit
  node index.js test         Send test WhatsApp notification

Environment Variables:
  SUPABASE_URL               Supabase project URL
  SUPABASE_SERVICE_KEY       Supabase service key
  WHATSAPP_API_TOKEN         WhatsApp Cloud API token
  WHATSAPP_PHONE_NUMBER_ID   WhatsApp phone number ID
  WHATSAPP_RECIPIENT_NUMBER  Your phone number (e.g., +6591234567)
  ANTHROPIC_API_KEY          Claude API key (optional)
  SCRAPE_INTERVAL_HOURS      Scrape interval in hours (default: 2)
  GEBIZ_BASE_URL             GeBIZ base URL (default: https://www.gebiz.gov.sg)
        `);
        process.exit(0);
    }

  } catch (error) {
    logger.error(`❌ Fatal error: ${error.message}`);
    logger.error(error.stack);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  logger.info('\n👋 Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  logger.info('\n👋 Received SIGTERM, shutting down...');
  process.exit(0);
});

// Start the application
main();
