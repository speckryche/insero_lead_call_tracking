'use client';

import { useTransition } from 'react';
import { setPrimaryContact } from '@/lib/actions';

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

interface ContactCardProps {
  contact: Contact;
  showSetPrimary?: boolean;
}

export function ContactCard({ contact, showSetPrimary = true }: ContactCardProps) {
  const [isPending, startTransition] = useTransition();

  const handleSetPrimary = () => {
    startTransition(async () => {
      await setPrimaryContact(contact.leadId, contact.id);
    });
  };

  const fullName = [contact.firstName, contact.lastName].filter(Boolean).join(' ') || 'Unknown Contact';

  return (
    <div className={`border rounded-lg p-4 ${contact.isPrimary ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-white'}`}>
      <div className="flex justify-between items-start mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="font-medium text-gray-900">{fullName}</h4>
            {contact.isPrimary && (
              <span className="inline-flex px-2 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                Primary
              </span>
            )}
          </div>
          {contact.jobTitle && (
            <p className="text-sm text-gray-600">{contact.jobTitle}</p>
          )}
          {contact.jobFunction && (
            <p className="text-xs text-gray-500">{contact.jobFunction}</p>
          )}
        </div>
        {showSetPrimary && !contact.isPrimary && (
          <button
            onClick={handleSetPrimary}
            disabled={isPending}
            className="text-xs text-blue-600 hover:text-blue-800 font-medium disabled:opacity-50"
          >
            {isPending ? 'Setting...' : 'Set as Primary'}
          </button>
        )}
      </div>

      <div className="space-y-1 mt-3">
        {contact.emailAddress && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-400">Email:</span>
            <a href={`mailto:${contact.emailAddress}`} className="text-blue-600 hover:underline">
              {contact.emailAddress}
            </a>
          </div>
        )}
        {contact.directPhoneNumber && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-400">Direct:</span>
            <a href={`tel:${contact.directPhoneNumber}`} className="text-blue-600 hover:underline">
              {contact.directPhoneNumber}
            </a>
          </div>
        )}
        {contact.mobilePhone && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-400">Mobile:</span>
            <a href={`tel:${contact.mobilePhone}`} className="text-blue-600 hover:underline">
              {contact.mobilePhone}
            </a>
          </div>
        )}
        {contact.linkedinContactProfileUrl && (
          <div className="flex items-center gap-2 text-sm">
            <a
              href={contact.linkedinContactProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline"
            >
              LinkedIn Profile
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
