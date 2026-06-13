import { createClient } from '@supabase/supabase-js';
import { logger } from './logger.js';

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY environment variables');
}

const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Check if a tender has already been seen (exists in database)
 * @param {string} refNo - GeBIZ reference number
 * @returns {Promise<boolean>} True if tender exists
 */
export async function isAlreadySeen(refNo) {
  try {
    const { data, error } = await supabase
      .from('tenders')
      .select('id')
      .eq('ref_no', refNo)
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
      logger.error(`❌ Error checking if tender exists: ${error.message}`);
      throw error;
    }

    return !!data;
  } catch (error) {
    logger.error(`❌ Database error in isAlreadySeen: ${error.message}`);
    throw error;
  }
}

/**
 * Save a new tender to the database
 * @param {Object} tender - Tender object
 * @returns {Promise<Object>} Inserted tender data
 */
export async function saveTender(tender) {
  try {
    const { data, error } = await supabase
      .from('tenders')
      .insert([{
        ref_no: tender.ref_no,
        title: tender.title,
        agency: tender.agency,
        category: tender.category,
        closing_date: tender.closing_date,
        url: tender.url,
        matched: tender.matched || false,
        match_reason: tender.match_reason || null,
        raw_data: tender.raw_data || tender
      }])
      .select()
      .single();

    if (error) {
      logger.error(`❌ Error saving tender: ${error.message}`);
      throw error;
    }

    logger.info(`✅ Saved tender: ${tender.ref_no}`);
    return data;
  } catch (error) {
    // Handle unique constraint violation (duplicate)
    if (error.code === '23505') {
      logger.warn(`⚠️  Tender already exists: ${tender.ref_no}`);
      return null;
    }
    logger.error(`❌ Database error in saveTender: ${error.message}`);
    throw error;
  }
}

/**
 * Mark a tender as notified (WhatsApp sent)
 * @param {string} refNo - GeBIZ reference number
 * @returns {Promise<Object>} Updated tender data
 */
export async function markNotified(refNo) {
  try {
    const { data, error } = await supabase
      .from('tenders')
      .update({
        notified: true,
        notified_at: new Date().toISOString()
      })
      .eq('ref_no', refNo)
      .select()
      .single();

    if (error) {
      logger.error(`❌ Error marking tender as notified: ${error.message}`);
      throw error;
    }

    logger.info(`✅ Marked as notified: ${refNo}`);
    return data;
  } catch (error) {
    logger.error(`❌ Database error in markNotified: ${error.message}`);
    throw error;
  }
}

/**
 * Get all matched but unnotified tenders (for recovery)
 * @returns {Promise<Array>} Array of unnotified tenders
 */
export async function getUnnotified() {
  try {
    const { data, error } = await supabase
      .from('tenders')
      .select('*')
      .eq('matched', true)
      .eq('notified', false)
      .order('scraped_at', { ascending: false });

    if (error) {
      logger.error(`❌ Error fetching unnotified tenders: ${error.message}`);
      throw error;
    }

    logger.info(`📋 Found ${data.length} unnotified matched tenders`);
    return data;
  } catch (error) {
    logger.error(`❌ Database error in getUnnotified: ${error.message}`);
    throw error;
  }
}

/**
 * Bulk save tenders (more efficient for large batches)
 * @param {Array} tenders - Array of tender objects
 * @returns {Promise<Array>} Array of inserted tenders
 */
export async function bulkSaveTenders(tenders) {
  try {
    const tendersToInsert = tenders.map(tender => ({
      ref_no: tender.ref_no,
      title: tender.title,
      agency: tender.agency,
      category: tender.category,
      closing_date: tender.closing_date,
      url: tender.url,
      matched: tender.matched || false,
      match_reason: tender.match_reason || null,
      raw_data: tender.raw_data || tender
    }));

    const { data, error } = await supabase
      .from('tenders')
      .insert(tendersToInsert)
      .select();

    if (error) {
      logger.error(`❌ Error bulk saving tenders: ${error.message}`);
      throw error;
    }

    logger.info(`✅ Bulk saved ${data.length} tenders`);
    return data;
  } catch (error) {
    logger.error(`❌ Database error in bulkSaveTenders: ${error.message}`);
    throw error;
  }
}

/**
 * Get tender statistics
 * @returns {Promise<Object>} Stats object
 */
export async function getStats() {
  try {
    const { count: totalCount } = await supabase
      .from('tenders')
      .select('*', { count: 'exact', head: true });

    const { count: matchedCount } = await supabase
      .from('tenders')
      .select('*', { count: 'exact', head: true })
      .eq('matched', true);

    const { count: notifiedCount } = await supabase
      .from('tenders')
      .select('*', { count: 'exact', head: true })
      .eq('notified', true);

    return {
      total: totalCount,
      matched: matchedCount,
      notified: notifiedCount,
      pending: matchedCount - notifiedCount
    };
  } catch (error) {
    logger.error(`❌ Database error in getStats: ${error.message}`);
    throw error;
  }
}

export { supabase };
