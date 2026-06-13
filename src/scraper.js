import { chromium } from 'playwright';
import { logger } from './logger.js';

const GEBIZ_BASE_URL = process.env.GEBIZ_BASE_URL || 'https://www.gebiz.gov.sg';
const GEBIZ_LISTING_URL = `${GEBIZ_BASE_URL}/ptn/opportunity/BOListing.xhtml?origin=menu`;

/**
 * Scrapes all open tender opportunities from GeBIZ
 * Handles JSF stateful pagination and extracts all tender details
 * @returns {Promise<Array>} Array of tender objects
 */
export async function scrapeGeBiz() {
  let browser;
  const allTenders = [];

  try {
    logger.info('🚀 Launching Playwright browser...');

    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    });

    const page = await context.newPage();

    // Navigate to GeBIZ listings
    logger.info(`🌐 Navigating to ${GEBIZ_LISTING_URL}`);
    await page.goto(GEBIZ_LISTING_URL, {
      waitUntil: 'networkidle',
      timeout: 60000
    });

    let pageNumber = 1;
    let hasNextPage = true;

    while (hasNextPage) {
      logger.info(`📄 Scraping page ${pageNumber}...`);

      // Wait for table to load
      await page.waitForSelector('table', { timeout: 30000 });

      // Extract tender rows from current page
      const pageTenders = await extractTendersFromPage(page);
      allTenders.push(...pageTenders);

      logger.info(`✅ Extracted ${pageTenders.length} tenders from page ${pageNumber}`);

      // Check if there's a next page button
      const nextButton = await page.$('a.ui-paginator-next:not(.ui-state-disabled)');

      if (nextButton) {
        logger.info('⏭️  Moving to next page...');

        // Click next page and wait for navigation
        await Promise.all([
          page.waitForLoadState('networkidle', { timeout: 30000 }),
          nextButton.click()
        ]);

        // Add delay to avoid rate limiting
        await page.waitForTimeout(1500);

        pageNumber++;
      } else {
        logger.info('📋 No more pages available');
        hasNextPage = false;
      }
    }

    logger.info(`✅ Total tenders scraped: ${allTenders.length}`);
    return allTenders;

  } catch (error) {
    logger.error(`❌ Scraper error: ${error.message}`);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
      logger.info('🔒 Browser closed');
    }
  }
}

/**
 * Extracts tender data from the current page
 * @param {Page} page - Playwright page object
 * @returns {Promise<Array>} Array of tender objects
 */
async function extractTendersFromPage(page) {
  return await page.evaluate(() => {
    const tenders = [];
    const rows = document.querySelectorAll('table tbody tr');

    rows.forEach(row => {
      try {
        const cells = row.querySelectorAll('td');
        if (cells.length < 5) return; // Skip invalid rows

        // Extract ref number and link
        const refCell = cells[0];
        const refLink = refCell.querySelector('a');
        const refNo = refLink ? refLink.textContent.trim() : '';
        const detailUrl = refLink ? refLink.href : '';

        // Extract other fields
        const title = cells[1]?.textContent.trim() || '';
        const agency = cells[2]?.textContent.trim() || '';
        const category = cells[3]?.textContent.trim() || '';
        const closingDate = cells[4]?.textContent.trim() || '';

        if (refNo && title) {
          tenders.push({
            ref_no: refNo,
            title: title,
            agency: agency,
            category: category,
            closing_date: closingDate,
            url: detailUrl,
            raw_data: {
              ref_no: refNo,
              title: title,
              agency: agency,
              category: category,
              closing_date: closingDate,
              url: detailUrl
            }
          });
        }
      } catch (err) {
        console.error('Error parsing row:', err);
      }
    });

    return tenders;
  });
}

/**
 * Scrapes with retry logic
 * @param {number} maxRetries - Maximum number of retry attempts
 * @returns {Promise<Array>} Array of tender objects
 */
export async function scrapeWithRetry(maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      logger.info(`🔄 Scrape attempt ${attempt}/${maxRetries}`);
      const tenders = await scrapeGeBiz();
      return tenders;
    } catch (error) {
      logger.error(`❌ Attempt ${attempt} failed: ${error.message}`);

      if (attempt === maxRetries) {
        logger.error('❌ All retry attempts exhausted');
        throw error;
      }

      // Wait before retrying (exponential backoff)
      const waitTime = Math.pow(2, attempt) * 1000;
      logger.info(`⏳ Waiting ${waitTime/1000}s before retry...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }
}
