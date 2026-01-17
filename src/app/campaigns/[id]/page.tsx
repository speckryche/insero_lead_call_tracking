import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getCampaign, getLeads, getCampaignStats } from '@/lib/actions';
import { getUser } from '@/lib/auth-actions';
import { LeadFilters } from '@/components/LeadFilters';

export const dynamic = 'force-dynamic';

async function requireAuth() {
  const user = await getUser();
  if (!user) {
    redirect('/login');
  }
  return user;
}

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{
  search?: string;
  status?: string;
  sort?: string;
  companies?: string;
  contacts?: string;
  duplicates?: string;
}>;

export default async function CampaignDashboard({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  await requireAuth();
  const { id } = await params;
  const campaignId = parseInt(id, 10);

  if (isNaN(campaignId)) {
    notFound();
  }

  const campaign = await getCampaign(campaignId);
  if (!campaign) {
    notFound();
  }

  const searchParamsResolved = await searchParams;
  const search = searchParamsResolved.search || '';
  const status = searchParamsResolved.status || 'all';
  const sort = searchParamsResolved.sort || 'default';

  // Import result params
  const importedCompanies = searchParamsResolved.companies ? parseInt(searchParamsResolved.companies, 10) : null;
  const importedContacts = searchParamsResolved.contacts ? parseInt(searchParamsResolved.contacts, 10) : null;
  const duplicatesSkipped = searchParamsResolved.duplicates ? parseInt(searchParamsResolved.duplicates, 10) : null;
  const showImportBanner = importedCompanies !== null || importedContacts !== null;

  const [leads, stats] = await Promise.all([
    getLeads(campaignId, search, status, sort),
    getCampaignStats(campaignId),
  ]);

  const statusColors: Record<string, string> = {
    new: 'bg-blue-100 text-blue-800',
    left_vm_emailed: 'bg-orange-100 text-orange-800',
    contacted: 'bg-yellow-100 text-yellow-800',
    meeting_set: 'bg-green-100 text-green-800',
    not_interested: 'bg-gray-100 text-gray-800',
  };

  const statusLabels: Record<string, string> = {
    new: 'New',
    left_vm_emailed: 'Left VM / Emailed',
    contacted: 'Contacted',
    meeting_set: 'Meeting Set',
    not_interested: 'Not Interested',
  };

  return (
    <div>
      <div className="mb-6">
        <Link href="/" className="text-blue-600 hover:text-blue-800 font-medium">
          ← Back to Campaigns
        </Link>
      </div>

      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{campaign.name}</h1>
        <Link
          href={`/import?campaign=${campaignId}`}
          className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700"
        >
          Add Leads
        </Link>
      </div>

      {/* Import Success Banner */}
      {showImportBanner && (
        <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-green-800">Import Complete</h3>
              <div className="mt-1 text-sm text-green-700">
                {importedCompanies !== null && importedCompanies > 0 && (
                  <span>{importedCompanies} new {importedCompanies === 1 ? 'company' : 'companies'} created. </span>
                )}
                {importedContacts !== null && importedContacts > 0 && (
                  <span>{importedContacts} {importedContacts === 1 ? 'contact' : 'contacts'} added. </span>
                )}
                {duplicatesSkipped !== null && duplicatesSkipped > 0 && (
                  <span className="text-amber-700">{duplicatesSkipped} duplicate {duplicatesSkipped === 1 ? 'contact' : 'contacts'} skipped.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
          <div className="text-sm text-gray-500">Total Leads</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-2xl font-bold text-blue-600">{stats.new}</div>
          <div className="text-sm text-gray-500">New</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-2xl font-bold text-orange-600">{stats.leftVmEmailed}</div>
          <div className="text-sm text-gray-500">Left VM / Emailed</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-2xl font-bold text-yellow-600">{stats.contacted}</div>
          <div className="text-sm text-gray-500">Contacted</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-2xl font-bold text-green-600">{stats.meetingSet}</div>
          <div className="text-sm text-gray-500">Meeting Set</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-2xl font-bold text-gray-600">{stats.notInterested}</div>
          <div className="text-sm text-gray-500">Not Interested</div>
        </div>
      </div>

      {/* Filters */}
      <LeadFilters campaignId={campaignId} currentSearch={search} currentStatus={status} currentSort={sort} />

      {/* Leads Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden overflow-x-auto">
        {leads.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <p className="mb-4">No leads found.</p>
            <Link
              href={`/import?campaign=${campaignId}`}
              className="text-blue-600 hover:text-blue-800 font-medium"
            >
              Add leads to this campaign →
            </Link>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Company
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Primary Contact
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Contacts
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  City
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Emp
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {leads.map((lead) => {
                const primaryContact = lead.primaryContact;
                const contactName = primaryContact
                  ? [primaryContact.firstName, primaryContact.lastName].filter(Boolean).join(' ')
                  : '-';
                return (
                  <tr key={lead.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">{lead.companyName}</div>
                      <div className="text-xs text-gray-500">{lead.primaryIndustry}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-gray-900">{contactName}</div>
                      {primaryContact?.jobTitle && (
                        <div className="text-xs text-gray-500">{primaryContact.jobTitle}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-900">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                        {lead.contactCount || 0}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-gray-900">{lead.companyCity}</div>
                      <div className="text-xs text-gray-500">{lead.companyState}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-900">{lead.employees || '-'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          statusColors[lead.status] || statusColors.new
                        }`}
                      >
                        {statusLabels[lead.status] || lead.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/leads/${lead.id}`}
                        className="text-blue-600 hover:text-blue-800 font-medium"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
