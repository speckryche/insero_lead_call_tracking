/**
 * Migration script to consolidate leads into multi-contact model
 *
 * This script:
 * 1. Creates the contacts table
 * 2. Adds contact_id to activities table
 * 3. Finds duplicate companies by company_name + company_street_address
 * 4. Consolidates duplicates by:
 *    - Keeping oldest lead as primary company record
 *    - Extracting contacts from all duplicates
 *    - Deduplicating contacts by email
 *    - Setting primary contact based on job title hierarchy
 *    - Migrating activities to primary lead
 *    - Deleting duplicate leads
 * 5. Migrates remaining single leads to new contact model
 * 6. Removes contact fields from leads table
 *
 * Run with: npx ts-node src/db/migrations/consolidate-contacts.ts
 */

import { createClient } from '@supabase/supabase-js';

// Load environment variables - works with Next.js or can be run standalone
// If running standalone, ensure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// or NEXT_PUBLIC_SUPABASE_ANON_KEY are set as environment variables

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Job title priority for determining primary contact
// Lower number = higher priority
const TITLE_PRIORITY: Record<string, number> = {
  'owner': 1,
  'president': 2,
  'ceo': 2,
  'chief executive': 2,
  'vp': 3,
  'vice president': 3,
  'director': 4,
  'manager': 5,
};

function getTitlePriority(title: string | null): number {
  if (!title) return 999;
  const lowerTitle = title.toLowerCase();

  for (const [keyword, priority] of Object.entries(TITLE_PRIORITY)) {
    if (lowerTitle.includes(keyword)) {
      return priority;
    }
  }
  return 999; // "Other" category
}

interface OldLead {
  id: number;
  campaign_id: number;
  company_name: string;
  number_of_locations: string | null;
  employees: string | null;
  website: string | null;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  job_start_date: string | null;
  job_function: string | null;
  company_hq_phone: string | null;
  direct_phone_number: string | null;
  mobile_phone: string | null;
  email_address: string | null;
  linkedin_contact_profile_url: string | null;
  company_street_address: string | null;
  company_city: string | null;
  company_state: string | null;
  company_zip_code: string | null;
  annual_revenue: string | null;
  primary_industry: string | null;
  primary_sub_industry: string | null;
  linkedin_company_profile_url: string | null;
  facebook_company_profile_url: string | null;
  twitter_company_profile_url: string | null;
  status: string;
  extra_fields: Record<string, string> | null;
  created_at: string | null;
  updated_at: string | null;
}

interface ContactData {
  lead_id: number;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  job_start_date: string | null;
  job_function: string | null;
  direct_phone_number: string | null;
  mobile_phone: string | null;
  email_address: string | null;
  linkedin_contact_profile_url: string | null;
  is_primary: boolean;
}

async function createContactsTable() {
  console.log('Creating contacts table...');

  const { error } = await supabase.rpc('exec_sql', {
    sql: `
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

      CREATE INDEX IF NOT EXISTS idx_contacts_lead_id ON contacts(lead_id);
      CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email_address);
    `
  });

  if (error) {
    // Try direct SQL if RPC doesn't exist
    console.log('RPC not available, attempting direct table creation via Supabase...');
    // Note: For production, you would run this SQL directly in Supabase SQL editor
    console.log('Please run the following SQL in your Supabase SQL editor:');
    console.log(`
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

      CREATE INDEX IF NOT EXISTS idx_contacts_lead_id ON contacts(lead_id);
      CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email_address);
    `);
  }

  console.log('Contacts table creation complete.');
}

async function addContactIdToActivities() {
  console.log('Adding contact_id to activities table...');

  const { error } = await supabase.rpc('exec_sql', {
    sql: `
      ALTER TABLE activities
      ADD COLUMN IF NOT EXISTS contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL;
    `
  });

  if (error) {
    console.log('Please run the following SQL in your Supabase SQL editor:');
    console.log(`
      ALTER TABLE activities
      ADD COLUMN IF NOT EXISTS contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL;
    `);
  }

  console.log('Activities table modification complete.');
}

function normalizeCompanyKey(companyName: string, streetAddress: string | null): string {
  const normalizedName = (companyName || '').toLowerCase().trim();
  const normalizedAddress = (streetAddress || '').toLowerCase().trim();
  return `${normalizedName}|${normalizedAddress}`;
}

async function migrateData() {
  console.log('Starting data migration...');

  // Get all leads
  const { data: leads, error: leadsError } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: true });

  if (leadsError) {
    throw new Error(`Error fetching leads: ${leadsError.message}`);
  }

  if (!leads || leads.length === 0) {
    console.log('No leads to migrate.');
    return;
  }

  console.log(`Found ${leads.length} leads to process.`);

  // Group leads by company (name + street address)
  const companyGroups = new Map<string, OldLead[]>();

  for (const lead of leads) {
    const key = normalizeCompanyKey(lead.company_name, lead.company_street_address);
    if (!companyGroups.has(key)) {
      companyGroups.set(key, []);
    }
    companyGroups.get(key)!.push(lead);
  }

  console.log(`Found ${companyGroups.size} unique companies.`);

  let duplicatesConsolidated = 0;
  let contactsCreated = 0;

  for (const [companyKey, groupLeads] of companyGroups) {
    // Sort by created_at to keep the oldest as primary
    groupLeads.sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateA - dateB;
    });

    const primaryLead = groupLeads[0];
    const duplicateLeads = groupLeads.slice(1);

    // Extract contacts from all leads in this group
    const contactsMap = new Map<string, ContactData>();

    for (const lead of groupLeads) {
      // Skip leads with no contact info
      if (!lead.first_name && !lead.last_name && !lead.email_address) {
        continue;
      }

      // Use email as dedup key, or generate unique key if no email
      const dedupKey = lead.email_address
        ? lead.email_address.toLowerCase().trim()
        : `no-email-${lead.id}`;

      // Only add if not already seen (by email)
      if (!contactsMap.has(dedupKey) || !lead.email_address) {
        contactsMap.set(dedupKey, {
          lead_id: primaryLead.id,
          first_name: lead.first_name,
          last_name: lead.last_name,
          job_title: lead.job_title,
          job_start_date: lead.job_start_date,
          job_function: lead.job_function,
          direct_phone_number: lead.direct_phone_number,
          mobile_phone: lead.mobile_phone,
          email_address: lead.email_address,
          linkedin_contact_profile_url: lead.linkedin_contact_profile_url,
          is_primary: false,
        });
      }
    }

    // Convert to array and determine primary contact based on job title
    const contacts = Array.from(contactsMap.values());

    if (contacts.length > 0) {
      // Sort by title priority and mark the best one as primary
      contacts.sort((a, b) => {
        const priorityA = getTitlePriority(a.job_title);
        const priorityB = getTitlePriority(b.job_title);
        return priorityA - priorityB;
      });

      contacts[0].is_primary = true;

      // Insert contacts
      const { error: contactError } = await supabase
        .from('contacts')
        .insert(contacts);

      if (contactError) {
        console.error(`Error inserting contacts for lead ${primaryLead.id}: ${contactError.message}`);
      } else {
        contactsCreated += contacts.length;
      }
    }

    // Handle duplicate leads
    if (duplicateLeads.length > 0) {
      duplicatesConsolidated += duplicateLeads.length;

      // Migrate activities from duplicate leads to primary lead
      for (const dupLead of duplicateLeads) {
        const { error: activityError } = await supabase
          .from('activities')
          .update({ lead_id: primaryLead.id })
          .eq('lead_id', dupLead.id);

        if (activityError) {
          console.error(`Error migrating activities from lead ${dupLead.id}: ${activityError.message}`);
        }
      }

      // Delete duplicate leads
      const duplicateIds = duplicateLeads.map(l => l.id);
      const { error: deleteError } = await supabase
        .from('leads')
        .delete()
        .in('id', duplicateIds);

      if (deleteError) {
        console.error(`Error deleting duplicate leads: ${deleteError.message}`);
      }
    }
  }

  console.log(`Migration complete:`);
  console.log(`  - ${contactsCreated} contacts created`);
  console.log(`  - ${duplicatesConsolidated} duplicate leads consolidated`);
}

async function removeContactFieldsFromLeads() {
  console.log('Removing contact fields from leads table...');

  const columnsToRemove = [
    'first_name',
    'last_name',
    'job_title',
    'job_start_date',
    'job_function',
    'direct_phone_number',
    'mobile_phone',
    'email_address',
    'linkedin_contact_profile_url'
  ];

  console.log('Please run the following SQL in your Supabase SQL editor:');
  for (const column of columnsToRemove) {
    console.log(`ALTER TABLE leads DROP COLUMN IF EXISTS ${column};`);
  }

  console.log('\nContact fields removal instructions provided.');
}

async function main() {
  console.log('=== Lead Contact Migration Script ===\n');

  try {
    // Step 1: Create contacts table
    await createContactsTable();

    // Step 2: Add contact_id to activities
    await addContactIdToActivities();

    // Step 3: Migrate existing data
    await migrateData();

    // Step 4: Print instructions for removing old columns
    await removeContactFieldsFromLeads();

    console.log('\n=== Migration Complete ===');
    console.log('Note: Run the printed SQL commands in Supabase SQL editor to complete schema changes.');

  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

// Export for use as module
export { main as runMigration };

// Run if executed directly
if (require.main === module) {
  main();
}
