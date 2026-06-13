import axios from 'axios';
import { logger } from './logger.js';

const WHATSAPP_API_TOKEN = process.env.WHATSAPP_API_TOKEN;
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const WHATSAPP_RECIPIENT_NUMBER = process.env.WHATSAPP_RECIPIENT_NUMBER;

/**
 * Format tender data into WhatsApp message
 * @param {Object} tender - Tender object with match details
 * @returns {string} Formatted message
 */
function formatTenderMessage(tender) {
  return `🚨 *New GeBIZ Tender Match!*

📋 *Ref:* ${tender.ref_no}
🏢 *Agency:* ${tender.agency}
📌 *Title:* ${tender.title}
🏷️ *Category:* ${tender.category}
📅 *Closing:* ${tender.closing_date}
🎯 *Match Reason:* ${tender.match_reason || 'AI-powered match'}

🔗 View Tender:
${tender.url}

_Sent by T3X GeBIZ Alert Bot_`;
}

/**
 * Send WhatsApp message using Cloud API
 * @param {string} message - Message text to send
 * @param {string} recipientNumber - Recipient phone number (optional, defaults to env var)
 * @returns {Promise<Object>} API response
 */
export async function sendWhatsAppMessage(message, recipientNumber = null) {
  if (!WHATSAPP_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error('Missing WhatsApp API credentials in environment variables');
  }

  const recipient = recipientNumber || WHATSAPP_RECIPIENT_NUMBER;

  if (!recipient) {
    throw new Error('No recipient phone number provided');
  }

  const url = `https://graph.facebook.com/v18.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`;

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: recipient,
    type: 'text',
    text: {
      preview_url: true,
      body: message
    }
  };

  try {
    const response = await axios.post(url, payload, {
      headers: {
        'Authorization': `Bearer ${WHATSAPP_API_TOKEN}`,
        'Content-Type': 'application/json'
      }
    });

    logger.info(`✅ WhatsApp message sent successfully`);
    return response.data;

  } catch (error) {
    logger.error(`❌ WhatsApp API error: ${error.response?.data?.error?.message || error.message}`);
    throw error;
  }
}

/**
 * Send tender notification via WhatsApp with retry logic
 * @param {Object} tender - Tender object
 * @param {number} maxRetries - Maximum retry attempts
 * @returns {Promise<Object>} API response
 */
export async function notifyTender(tender, maxRetries = 3) {
  const message = formatTenderMessage(tender);

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      logger.info(`📱 Sending WhatsApp notification for ${tender.ref_no} (attempt ${attempt}/${maxRetries})`);

      const result = await sendWhatsAppMessage(message);

      logger.info(`✅ Notification sent for ${tender.ref_no}`);
      return result;

    } catch (error) {
      logger.error(`❌ Notification attempt ${attempt} failed: ${error.message}`);

      if (attempt === maxRetries) {
        logger.error(`❌ All retry attempts exhausted for ${tender.ref_no}`);
        throw error;
      }

      // Wait before retrying (exponential backoff)
      const waitTime = Math.pow(2, attempt) * 1000;
      logger.info(`⏳ Waiting ${waitTime/1000}s before retry...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }
}

/**
 * Send batch notifications for multiple tenders
 * @param {Array} tenders - Array of tender objects
 * @returns {Promise<Array>} Array of results { tender, success, error }
 */
export async function notifyTenders(tenders) {
  logger.info(`📢 Sending notifications for ${tenders.length} tenders`);

  const results = [];

  for (const tender of tenders) {
    try {
      await notifyTender(tender);
      results.push({ tender, success: true });

      // Small delay between messages to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000));

    } catch (error) {
      logger.error(`❌ Failed to notify tender ${tender.ref_no}: ${error.message}`);
      results.push({ tender, success: false, error: error.message });
    }
  }

  const successCount = results.filter(r => r.success).length;
  logger.info(`✅ Sent ${successCount}/${tenders.length} notifications`);

  return results;
}

/**
 * Send a test notification
 * @param {string} recipientNumber - Optional recipient number
 * @returns {Promise<Object>} API response
 */
export async function sendTestNotification(recipientNumber = null) {
  const testMessage = `🧪 *GeBIZ Alert System - Test*

This is a test notification from the T3X GeBIZ Alert Bot.

✅ System is running correctly!

_Sent by T3X GeBIZ Alert Bot_`;

  logger.info('📱 Sending test notification...');
  return await sendWhatsAppMessage(testMessage, recipientNumber);
}
