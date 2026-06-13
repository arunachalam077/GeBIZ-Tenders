import Anthropic from '@anthropic-ai/sdk';
import { T3X_KEYWORDS, MATCH_THRESHOLD } from '../config/keywords.js';
import { logger } from './logger.js';

// Initialize Anthropic client (optional - only if API key provided)
let anthropic = null;
if (process.env.ANTHROPIC_API_KEY) {
  anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY
  });
}

/**
 * Layer 1: Fast keyword-based matching
 * Scores tender based on keyword matches
 * @param {Object} tender - Tender object with title, category, agency
 * @returns {Object} { score, matchedCategories, matchedKeywords }
 */
function keywordMatch(tender) {
  const searchText = `${tender.title} ${tender.category} ${tender.agency}`.toLowerCase();

  let score = 0;
  const matchedCategories = [];
  const matchedKeywords = [];

  // Score based on category and keyword matches
  for (const [category, keywords] of Object.entries(T3X_KEYWORDS)) {
    let categoryMatched = false;

    for (const keyword of keywords) {
      if (searchText.includes(keyword.toLowerCase())) {
        matchedKeywords.push(keyword);
        score += 1; // +1 per keyword match
        categoryMatched = true;
      }
    }

    if (categoryMatched) {
      matchedCategories.push(category);
      score += 2; // +2 bonus per category with matches
    }
  }

  return {
    score,
    matchedCategories,
    matchedKeywords
  };
}

/**
 * Layer 2: AI-powered matching using Claude
 * More accurate semantic matching for edge cases
 * @param {Object} tender - Tender object
 * @returns {Promise<Object>} { matched, score, reason }
 */
async function aiMatch(tender) {
  if (!anthropic) {
    logger.warn('⚠️  Claude API not configured, skipping AI match');
    return { matched: false, score: 0, reason: 'Claude API not configured' };
  }

  try {
    const prompt = `You are analyzing a Singapore government tender to determine if it matches a technology company's capabilities.

Company: T3X
Capabilities:
- Software development (web apps, mobile apps, portals, APIs, full-stack)
- AI & Machine Learning (chatbots, NLP, computer vision, generative AI)
- Robotic Process Automation (RPA, workflow automation)
- IT Services (consultancy, cloud migration, system integration)
- IoT (smart building, sensors, connected devices)
- Data Analytics (BI, dashboards, data pipelines)

Tender Details:
- Reference: ${tender.ref_no}
- Title: ${tender.title}
- Agency: ${tender.agency}
- Category: ${tender.category}

Task: Analyze if this tender is relevant to T3X's capabilities.

Respond in this exact JSON format:
{
  "matched": true/false,
  "score": 0-10,
  "reason": "brief explanation of why it matches or doesn't match"
}

Score guide:
- 9-10: Perfect match (core capability like "AI chatbot development")
- 7-8: Strong match (related like "digital transformation with automation")
- 5-6: Moderate match (adjacent like "IT infrastructure with some software")
- 3-4: Weak match (tangential like "hardware with minor software component")
- 0-2: No match (unrelated like "construction" or "catering")`;

    const message = await anthropic.messages.create({
      model: 'claude-haiku-4-20250514',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: prompt
      }]
    });

    const responseText = message.content[0].text;
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      logger.error('❌ Failed to parse Claude response');
      return { matched: false, score: 0, reason: 'Failed to parse AI response' };
    }

    const result = JSON.parse(jsonMatch[0]);
    logger.info(`🤖 AI Match Result: ${result.matched} (score: ${result.score}/10) - ${result.reason}`);

    return result;

  } catch (error) {
    logger.error(`❌ AI matching error: ${error.message}`);
    return { matched: false, score: 0, reason: `AI error: ${error.message}` };
  }
}

/**
 * Two-layer matching: keyword + AI
 * @param {Object} tender - Tender object
 * @returns {Promise<Object>} Match result with score and reason
 */
export async function matchTender(tender) {
  logger.info(`🔍 Matching tender: ${tender.ref_no} - ${tender.title.substring(0, 60)}...`);

  // Layer 1: Keyword matching (fast, free)
  const keywordResult = keywordMatch(tender);
  logger.info(`📊 Keyword score: ${keywordResult.score} | Categories: ${keywordResult.matchedCategories.join(', ')}`);

  // If keyword score is below threshold, skip AI matching
  if (keywordResult.score < MATCH_THRESHOLD) {
    logger.info(`❌ Below threshold (${MATCH_THRESHOLD}), skipping AI match`);
    return {
      matched: false,
      score: keywordResult.score,
      reason: 'Keyword score below threshold',
      keywordResult
    };
  }

  // Layer 2: AI matching (more accurate)
  const aiResult = await aiMatch(tender);

  // Final decision: both layers must agree (OR use AI score if available)
  const finalMatched = aiResult.score >= 5; // AI score >= 5 means match
  const finalScore = aiResult.score || keywordResult.score;
  const finalReason = aiResult.reason ||
    `Keywords: ${keywordResult.matchedKeywords.slice(0, 3).join(', ')}`;

  logger.info(`${finalMatched ? '✅' : '❌'} Final match: ${finalMatched} (score: ${finalScore})`);

  return {
    matched: finalMatched,
    score: finalScore,
    reason: finalReason,
    keywordResult,
    aiResult
  };
}

/**
 * Batch match multiple tenders
 * @param {Array} tenders - Array of tender objects
 * @returns {Promise<Array>} Array of matched tenders with match results
 */
export async function matchTenders(tenders) {
  logger.info(`🎯 Starting batch matching for ${tenders.length} tenders`);

  const results = [];

  for (const tender of tenders) {
    try {
      const matchResult = await matchTender(tender);

      if (matchResult.matched) {
        results.push({
          ...tender,
          matched: true,
          match_score: matchResult.score,
          match_reason: matchResult.reason
        });
      }

      // Small delay between AI calls to avoid rate limiting
      if (anthropic) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }

    } catch (error) {
      logger.error(`❌ Error matching tender ${tender.ref_no}: ${error.message}`);
    }
  }

  logger.info(`✅ Matched ${results.length}/${tenders.length} tenders`);
  return results;
}
