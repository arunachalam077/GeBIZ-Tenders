-- GeBIZ Alert System - Supabase Database Schema
-- Run this SQL in your Supabase SQL Editor

-- Create tenders table
CREATE TABLE IF NOT EXISTS tenders (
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

-- Create unique index for fast dedupe lookup
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenders_ref_no ON tenders(ref_no);

-- Create index for matched tenders
CREATE INDEX IF NOT EXISTS idx_tenders_matched ON tenders(matched);

-- Create index for notified tenders
CREATE INDEX IF NOT EXISTS idx_tenders_notified ON tenders(notified);

-- Create index for scraped_at for chronological queries
CREATE INDEX IF NOT EXISTS idx_tenders_scraped_at ON tenders(scraped_at DESC);

-- Optional: Create a view for matched but unnotified tenders
CREATE OR REPLACE VIEW pending_notifications AS
SELECT
  id,
  ref_no,
  title,
  agency,
  category,
  closing_date,
  url,
  match_reason,
  scraped_at
FROM tenders
WHERE matched = true AND notified = false
ORDER BY scraped_at DESC;

-- Optional: Create a view for statistics
CREATE OR REPLACE VIEW tender_statistics AS
SELECT
  COUNT(*) as total_tenders,
  COUNT(*) FILTER (WHERE matched = true) as matched_tenders,
  COUNT(*) FILTER (WHERE notified = true) as notified_tenders,
  COUNT(*) FILTER (WHERE matched = true AND notified = false) as pending_notifications,
  MIN(scraped_at) as first_scrape,
  MAX(scraped_at) as last_scrape
FROM tenders;
