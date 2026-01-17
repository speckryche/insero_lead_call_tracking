import { pgTable, serial, text, timestamp, integer, boolean } from 'drizzle-orm/pg-core';

export const leads = pgTable('leads', {
  id: serial('id').primaryKey(),

  // Company info
  companyName: text('company_name').notNull(),
  numberOfLocations: text('number_of_locations'),
  employees: text('employees'),
  website: text('website'),

  // Phone numbers (company-level)
  companyHqPhone: text('company_hq_phone'),

  // Address
  companyStreetAddress: text('company_street_address'),
  companyCity: text('company_city'),
  companyState: text('company_state'),
  companyZipCode: text('company_zip_code'),

  // Business info
  annualRevenue: text('annual_revenue'),
  primaryIndustry: text('primary_industry'),
  primarySubIndustry: text('primary_sub_industry'),

  // Company social profiles
  linkedinCompanyProfileUrl: text('linkedin_company_profile_url'),
  facebookCompanyProfileUrl: text('facebook_company_profile_url'),
  twitterCompanyProfileUrl: text('twitter_company_profile_url'),

  // Tracking fields
  status: text('status').notNull().default('new'), // new, contacted, meeting_set, not_interested
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const contacts = pgTable('contacts', {
  id: serial('id').primaryKey(),
  leadId: integer('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),

  // Contact info
  firstName: text('first_name'),
  lastName: text('last_name'),
  jobTitle: text('job_title'),
  jobStartDate: text('job_start_date'),
  jobFunction: text('job_function'),

  // Phone numbers
  directPhoneNumber: text('direct_phone_number'),
  mobilePhone: text('mobile_phone'),

  // Email & social
  emailAddress: text('email_address'),
  linkedinContactProfileUrl: text('linkedin_contact_profile_url'),

  // Primary contact flag
  isPrimary: boolean('is_primary').notNull().default(false),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const activities = pgTable('activities', {
  id: serial('id').primaryKey(),
  leadId: integer('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),
  contactId: integer('contact_id').references(() => contacts.id, { onDelete: 'set null' }),

  contactMethod: text('contact_method').notNull(), // call, email, text
  notes: text('notes'),

  createdAt: timestamp('created_at').defaultNow(),
});

export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;
export type Activity = typeof activities.$inferSelect;
export type NewActivity = typeof activities.$inferInsert;
