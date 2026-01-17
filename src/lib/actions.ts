'use server';

import { supabase, Lead, Contact, NewActivity, Campaign } from './supabase';
import { revalidatePath } from 'next/cache';

// Job title priority for determining primary contact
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
  return 999;
}

// Campaign functions
export async function getCampaigns() {
  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function getCampaign(id: number) {
  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data;
}

export async function createCampaign(name: string) {
  const { data, error } = await supabase
    .from('campaigns')
    .insert({ name })
    .select()
    .single();

  if (error) throw error;
  revalidatePath('/');
  return data;
}

export async function getCampaignStats(campaignId: number) {
  const { data, error } = await supabase
    .from('leads')
    .select('status')
    .eq('campaign_id', campaignId);

  if (error) throw error;

  const allLeads = data || [];
  return {
    total: allLeads.length,
    new: allLeads.filter((l) => l.status === 'new').length,
    leftVmEmailed: allLeads.filter((l) => l.status === 'left_vm_emailed').length,
    contacted: allLeads.filter((l) => l.status === 'contacted').length,
    meetingSet: allLeads.filter((l) => l.status === 'meeting_set').length,
    notInterested: allLeads.filter((l) => l.status === 'not_interested').length,
  };
}

// Contact functions
export async function getLeadContacts(leadId: number) {
  const { data, error } = await supabase
    .from('contacts')
    .select('*')
    .eq('lead_id', leadId)
    .order('is_primary', { ascending: false })
    .order('id', { ascending: true });

  if (error) throw error;

  return (data || []).map(mapContactToCamelCase);
}

export async function addContact(
  leadId: number,
  contactData: {
    firstName?: string | null;
    lastName?: string | null;
    jobTitle?: string | null;
    jobStartDate?: string | null;
    jobFunction?: string | null;
    directPhoneNumber?: string | null;
    mobilePhone?: string | null;
    emailAddress?: string | null;
    linkedinContactProfileUrl?: string | null;
  }
) {
  // Check if this is the first contact for the lead
  const { count } = await supabase
    .from('contacts')
    .select('*', { count: 'exact', head: true })
    .eq('lead_id', leadId);

  const isPrimary = count === 0;

  const { data, error } = await supabase
    .from('contacts')
    .insert({
      lead_id: leadId,
      first_name: contactData.firstName || null,
      last_name: contactData.lastName || null,
      job_title: contactData.jobTitle || null,
      job_start_date: contactData.jobStartDate || null,
      job_function: contactData.jobFunction || null,
      direct_phone_number: contactData.directPhoneNumber || null,
      mobile_phone: contactData.mobilePhone || null,
      email_address: contactData.emailAddress || null,
      linkedin_contact_profile_url: contactData.linkedinContactProfileUrl || null,
      is_primary: isPrimary,
    })
    .select()
    .single();

  if (error) throw error;

  revalidatePath(`/leads/${leadId}`);
  return mapContactToCamelCase(data);
}

export async function setPrimaryContact(leadId: number, contactId: number) {
  // First, unset all primary flags for this lead
  await supabase
    .from('contacts')
    .update({ is_primary: false, updated_at: new Date().toISOString() })
    .eq('lead_id', leadId);

  // Then set the new primary
  const { error } = await supabase
    .from('contacts')
    .update({ is_primary: true, updated_at: new Date().toISOString() })
    .eq('id', contactId);

  if (error) throw error;

  revalidatePath(`/leads/${leadId}`);
}

export async function checkDuplicateContact(leadId: number, email: string): Promise<boolean> {
  if (!email) return false;

  const { count, error } = await supabase
    .from('contacts')
    .select('*', { count: 'exact', head: true })
    .eq('lead_id', leadId)
    .ilike('email_address', email.trim());

  if (error) throw error;
  return (count || 0) > 0;
}

// Lead functions
export async function getLeads(campaignId: number, search?: string, status?: string, sort?: string) {
  // First get leads
  let query = supabase.from('leads').select('*').eq('campaign_id', campaignId);

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  switch (sort) {
    case 'employees_asc':
      query = query.order('employees', { ascending: true });
      break;
    case 'employees_desc':
      query = query.order('employees', { ascending: false });
      break;
    case 'locations_asc':
      query = query.order('number_of_locations', { ascending: true });
      break;
    case 'locations_desc':
      query = query.order('number_of_locations', { ascending: false });
      break;
    case 'city_asc':
      query = query.order('company_city', { ascending: true });
      break;
    case 'city_desc':
      query = query.order('company_city', { ascending: false });
      break;
    default:
      query = query.order('id', { ascending: false });
  }

  const { data: leads, error: leadsError } = await query;
  if (leadsError) throw leadsError;

  if (!leads || leads.length === 0) return [];

  // Get all contacts for these leads
  const leadIds = leads.map(l => l.id);
  const { data: contacts, error: contactsError } = await supabase
    .from('contacts')
    .select('*')
    .in('lead_id', leadIds);

  if (contactsError) throw contactsError;

  // Group contacts by lead_id
  const contactsByLead = new Map<number, typeof contacts>();
  for (const contact of contacts || []) {
    if (!contactsByLead.has(contact.lead_id)) {
      contactsByLead.set(contact.lead_id, []);
    }
    contactsByLead.get(contact.lead_id)!.push(contact);
  }

  // Map leads with their primary contact and contact count
  let result = leads.map(lead => {
    const leadContacts = contactsByLead.get(lead.id) || [];
    const primaryContact = leadContacts.find(c => c.is_primary) || leadContacts[0] || null;

    return {
      ...mapLeadToCamelCase(lead),
      primaryContact: primaryContact ? mapContactToCamelCase(primaryContact) : null,
      contactCount: leadContacts.length,
    };
  });

  // Apply search filter (now searches contacts too)
  if (search) {
    const searchLower = search.toLowerCase();
    result = result.filter(lead => {
      const companyMatch = lead.companyName?.toLowerCase().includes(searchLower);
      const contactMatch = lead.primaryContact && (
        lead.primaryContact.firstName?.toLowerCase().includes(searchLower) ||
        lead.primaryContact.lastName?.toLowerCase().includes(searchLower) ||
        lead.primaryContact.emailAddress?.toLowerCase().includes(searchLower)
      );
      return companyMatch || contactMatch;
    });
  }

  return result;
}

export async function getLead(id: number) {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  if (!data) return null;

  // Get contacts for this lead
  const { data: contacts } = await supabase
    .from('contacts')
    .select('*')
    .eq('lead_id', id)
    .order('is_primary', { ascending: false })
    .order('id', { ascending: true });

  const mappedContacts = (contacts || []).map(mapContactToCamelCase);
  const primaryContact = mappedContacts.find(c => c.isPrimary) || mappedContacts[0] || null;

  return {
    ...mapLeadToCamelCase(data),
    contacts: mappedContacts,
    primaryContact,
    contactCount: mappedContacts.length,
  };
}

export async function getLeadActivities(leadId: number) {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('lead_id', leadId)
    .order('id', { ascending: false });

  if (error) throw error;

  const activities = data || [];

  // Get contacts for activities that have contact_id
  const contactIds = activities
    .filter(a => a.contact_id)
    .map(a => a.contact_id);

  let contactsMap = new Map();
  if (contactIds.length > 0) {
    const { data: contacts } = await supabase
      .from('contacts')
      .select('*')
      .in('id', contactIds);

    for (const contact of contacts || []) {
      contactsMap.set(contact.id, mapContactToCamelCase(contact));
    }
  }

  return activities.map((a) => ({
    id: a.id,
    leadId: a.lead_id,
    contactId: a.contact_id,
    contactMethod: a.contact_method,
    notes: a.notes,
    createdAt: a.created_at,
    contact: a.contact_id ? contactsMap.get(a.contact_id) || null : null,
  }));
}

export async function updateLeadStatus(id: number, status: string) {
  const lead = await getLead(id);
  const { error } = await supabase
    .from('leads')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) throw error;

  revalidatePath('/');
  if (lead) {
    revalidatePath(`/campaigns/${lead.campaignId}`);
  }
  revalidatePath(`/leads/${id}`);
}

export async function addActivity(data: NewActivity) {
  const { error } = await supabase.from('activities').insert({
    lead_id: data.lead_id,
    contact_id: data.contact_id || null,
    contact_method: data.contact_method,
    notes: data.notes,
  });

  if (error) throw error;

  const lead = await getLead(data.lead_id);
  if (lead && lead.status === 'new') {
    await updateLeadStatus(data.lead_id, 'left_vm_emailed');
  }

  revalidatePath(`/leads/${data.lead_id}`);
}

export interface ImportLeadData {
  campaignId: number;
  mappedData: Record<string, string>;
  extraFields: Record<string, string>;
}

function normalizeCompanyKey(companyName: string, streetAddress: string | null): string {
  const normalizedName = (companyName || '').toLowerCase().trim();
  const normalizedAddress = (streetAddress || '').toLowerCase().trim();
  return `${normalizedName}|${normalizedAddress}`;
}

export async function importLeads(campaignId: number, leadsData: ImportLeadData[]) {
  if (leadsData.length === 0) return { count: 0, duplicatesSkipped: 0 };

  // Get existing leads for this campaign to check for duplicates
  const { data: existingLeads } = await supabase
    .from('leads')
    .select('id, company_name, company_street_address')
    .eq('campaign_id', campaignId);

  // Build a map of existing companies
  const existingCompanyMap = new Map<string, number>();
  for (const lead of existingLeads || []) {
    const key = normalizeCompanyKey(lead.company_name, lead.company_street_address);
    existingCompanyMap.set(key, lead.id);
  }

  // Get existing contacts' emails for deduplication
  const existingLeadIds = (existingLeads || []).map(l => l.id);
  let existingEmailsByLead = new Map<number, Set<string>>();

  if (existingLeadIds.length > 0) {
    const { data: existingContacts } = await supabase
      .from('contacts')
      .select('lead_id, email_address')
      .in('lead_id', existingLeadIds);

    for (const contact of existingContacts || []) {
      if (contact.email_address) {
        if (!existingEmailsByLead.has(contact.lead_id)) {
          existingEmailsByLead.set(contact.lead_id, new Set());
        }
        existingEmailsByLead.get(contact.lead_id)!.add(contact.email_address.toLowerCase().trim());
      }
    }
  }

  let leadsCreated = 0;
  let contactsCreated = 0;
  let duplicatesSkipped = 0;

  // Group import data by company
  const companyGroups = new Map<string, ImportLeadData[]>();
  for (const leadData of leadsData) {
    const key = normalizeCompanyKey(
      leadData.mappedData.company_name || 'Unknown Company',
      leadData.mappedData.company_street_address || null
    );
    if (!companyGroups.has(key)) {
      companyGroups.set(key, []);
    }
    companyGroups.get(key)!.push(leadData);
  }

  // Process each company group
  for (const [companyKey, groupData] of companyGroups) {
    let leadId: number;

    // Check if company already exists
    if (existingCompanyMap.has(companyKey)) {
      leadId = existingCompanyMap.get(companyKey)!;
    } else {
      // Create new lead (company)
      const firstRecord = groupData[0];
      const { data: newLead, error: leadError } = await supabase
        .from('leads')
        .insert({
          campaign_id: campaignId,
          company_name: firstRecord.mappedData.company_name || 'Unknown Company',
          number_of_locations: firstRecord.mappedData.number_of_locations || null,
          employees: firstRecord.mappedData.employees || null,
          website: firstRecord.mappedData.website || null,
          company_hq_phone: firstRecord.mappedData.company_hq_phone || null,
          company_street_address: firstRecord.mappedData.company_street_address || null,
          company_city: firstRecord.mappedData.company_city || null,
          company_state: firstRecord.mappedData.company_state || null,
          company_zip_code: firstRecord.mappedData.company_zip_code || null,
          annual_revenue: firstRecord.mappedData.annual_revenue || null,
          primary_industry: firstRecord.mappedData.primary_industry || null,
          primary_sub_industry: firstRecord.mappedData.primary_sub_industry || null,
          linkedin_company_profile_url: firstRecord.mappedData.linkedin_company_profile_url || null,
          facebook_company_profile_url: firstRecord.mappedData.facebook_company_profile_url || null,
          twitter_company_profile_url: firstRecord.mappedData.twitter_company_profile_url || null,
          status: 'new',
          extra_fields: Object.keys(firstRecord.extraFields).length > 0 ? firstRecord.extraFields : null,
        })
        .select()
        .single();

      if (leadError) throw leadError;
      leadId = newLead.id;
      leadsCreated++;
      existingCompanyMap.set(companyKey, leadId);
      existingEmailsByLead.set(leadId, new Set());
    }

    // Process contacts for this company
    const contactsToInsert: Array<{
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
    }> = [];

    const seenEmails = existingEmailsByLead.get(leadId) || new Set<string>();

    for (const record of groupData) {
      const email = record.mappedData.email_address?.toLowerCase().trim();

      // Skip if contact has email and it's a duplicate
      if (email && seenEmails.has(email)) {
        duplicatesSkipped++;
        continue;
      }

      // Skip if no contact info
      if (!record.mappedData.first_name && !record.mappedData.last_name && !email) {
        continue;
      }

      contactsToInsert.push({
        lead_id: leadId,
        first_name: record.mappedData.first_name || null,
        last_name: record.mappedData.last_name || null,
        job_title: record.mappedData.job_title || null,
        job_start_date: record.mappedData.job_start_date || null,
        job_function: record.mappedData.job_function || null,
        direct_phone_number: record.mappedData.direct_phone_number || null,
        mobile_phone: record.mappedData.mobile_phone || null,
        email_address: record.mappedData.email_address || null,
        linkedin_contact_profile_url: record.mappedData.linkedin_contact_profile_url || null,
        is_primary: false,
      });

      if (email) {
        seenEmails.add(email);
      }
    }

    if (contactsToInsert.length > 0) {
      // Sort by job title priority and mark best as primary
      contactsToInsert.sort((a, b) => {
        return getTitlePriority(a.job_title) - getTitlePriority(b.job_title);
      });

      // Check if lead already has contacts
      const { count: existingContactCount } = await supabase
        .from('contacts')
        .select('*', { count: 'exact', head: true })
        .eq('lead_id', leadId);

      // If no existing contacts, mark first as primary
      if ((existingContactCount || 0) === 0) {
        contactsToInsert[0].is_primary = true;
      }

      const { error: contactError } = await supabase
        .from('contacts')
        .insert(contactsToInsert);

      if (contactError) throw contactError;
      contactsCreated += contactsToInsert.length;
    }

    existingEmailsByLead.set(leadId, seenEmails);
  }

  revalidatePath('/');
  revalidatePath(`/campaigns/${campaignId}`);

  return {
    count: leadsCreated,
    contactsCreated,
    duplicatesSkipped,
  };
}

export async function deleteLead(id: number) {
  const lead = await getLead(id);
  const { error } = await supabase.from('leads').delete().eq('id', id);

  if (error) throw error;

  revalidatePath('/');
  if (lead) {
    revalidatePath(`/campaigns/${lead.campaignId}`);
  }
}

function mapLeadToCamelCase(lead: Lead) {
  return {
    id: lead.id,
    campaignId: lead.campaign_id,
    companyName: lead.company_name,
    numberOfLocations: lead.number_of_locations,
    employees: lead.employees,
    website: lead.website,
    companyHqPhone: lead.company_hq_phone,
    companyStreetAddress: lead.company_street_address,
    companyCity: lead.company_city,
    companyState: lead.company_state,
    companyZipCode: lead.company_zip_code,
    annualRevenue: lead.annual_revenue,
    primaryIndustry: lead.primary_industry,
    primarySubIndustry: lead.primary_sub_industry,
    linkedinCompanyProfileUrl: lead.linkedin_company_profile_url,
    facebookCompanyProfileUrl: lead.facebook_company_profile_url,
    twitterCompanyProfileUrl: lead.twitter_company_profile_url,
    status: lead.status,
    extraFields: lead.extra_fields,
    createdAt: lead.created_at,
    updatedAt: lead.updated_at,
  };
}

function mapContactToCamelCase(contact: Contact) {
  return {
    id: contact.id,
    leadId: contact.lead_id,
    firstName: contact.first_name,
    lastName: contact.last_name,
    jobTitle: contact.job_title,
    jobStartDate: contact.job_start_date,
    jobFunction: contact.job_function,
    directPhoneNumber: contact.direct_phone_number,
    mobilePhone: contact.mobile_phone,
    emailAddress: contact.email_address,
    linkedinContactProfileUrl: contact.linkedin_contact_profile_url,
    isPrimary: contact.is_primary,
    createdAt: contact.created_at,
    updatedAt: contact.updated_at,
  };
}
