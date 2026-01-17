'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ContactCard } from './ContactCard';
import { AddContactForm } from './AddContactForm';

interface Contact {
  id: number;
  leadId: number;
  firstName: string | null;
  lastName: string | null;
  jobTitle: string | null;
  jobFunction: string | null;
  directPhoneNumber: string | null;
  mobilePhone: string | null;
  emailAddress: string | null;
  linkedinContactProfileUrl: string | null;
  isPrimary: boolean;
}

interface ContactsSectionProps {
  leadId: number;
  contacts: Contact[];
}

export function ContactsSection({ leadId, contacts }: ContactsSectionProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const router = useRouter();

  const handleSuccess = () => {
    setShowAddForm(false);
    router.refresh();
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-gray-900">
          Contacts ({contacts.length})
        </h2>
        {!showAddForm && (
          <button
            onClick={() => setShowAddForm(true)}
            className="text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            + Add Contact
          </button>
        )}
      </div>

      {showAddForm && (
        <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <h3 className="font-medium text-gray-900 mb-3">Add New Contact</h3>
          <AddContactForm
            leadId={leadId}
            onCancel={() => setShowAddForm(false)}
            onSuccess={handleSuccess}
          />
        </div>
      )}

      {contacts.length === 0 ? (
        <p className="text-gray-500 text-center py-4">
          No contacts found for this company.
        </p>
      ) : (
        <div className="space-y-3">
          {contacts.map(contact => (
            <ContactCard key={contact.id} contact={contact} />
          ))}
        </div>
      )}
    </div>
  );
}
