-- Multi-Contact Lead Schema Migration
-- Run this in Supabase SQL Editor

-- Step 1: Create contacts table
CREATE TABLE IF NOT EXISTS contacts (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  first_name TEXT,
  last_name TEXT,
  job_title TEXT,
  job_start_date TEXT,
  job_function TEXT,
  direct_phone_number TEXT,
  mobile_phone TEXT,
  email_address TEXT,
  linkedin_contact_profile_url TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Step 2: Create indexes
CREATE INDEX IF NOT EXISTS idx_contacts_lead_id ON contacts(lead_id);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email_address);

-- Step 3: Add contact_id to activities table
ALTER TABLE activities
ADD COLUMN IF NOT EXISTS contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL;

-- Step 4: Migrate existing contact data from leads to contacts table
-- This creates a contact for each existing lead
INSERT INTO contacts (
  lead_id,
  first_name,
  last_name,
  job_title,
  job_start_date,
  job_function,
  direct_phone_number,
  mobile_phone,
  email_address,
  linkedin_contact_profile_url,
  is_primary,
  created_at,
  updated_at
)
SELECT
  id as lead_id,
  first_name,
  last_name,
  job_title,
  job_start_date,
  job_function,
  direct_phone_number,
  mobile_phone,
  email_address,
  linkedin_contact_profile_url,
  true as is_primary,
  created_at,
  updated_at
FROM leads
WHERE first_name IS NOT NULL OR last_name IS NOT NULL OR email_address IS NOT NULL;

-- Step 5: Remove contact fields from leads table (run after verifying migration)
-- WARNING: Only run these after verifying contacts were created correctly!
-- ALTER TABLE leads DROP COLUMN IF EXISTS first_name;
-- ALTER TABLE leads DROP COLUMN IF EXISTS last_name;
-- ALTER TABLE leads DROP COLUMN IF EXISTS job_title;
-- ALTER TABLE leads DROP COLUMN IF EXISTS job_start_date;
-- ALTER TABLE leads DROP COLUMN IF EXISTS job_function;
-- ALTER TABLE leads DROP COLUMN IF EXISTS direct_phone_number;
-- ALTER TABLE leads DROP COLUMN IF EXISTS mobile_phone;
-- ALTER TABLE leads DROP COLUMN IF EXISTS email_address;
-- ALTER TABLE leads DROP COLUMN IF EXISTS linkedin_contact_profile_url;
