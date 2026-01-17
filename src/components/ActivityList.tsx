interface Contact {
  id: number;
  firstName: string | null;
  lastName: string | null;
}

interface ActivityWithContact {
  id: number;
  leadId: number;
  contactId: number | null;
  contactMethod: string;
  notes: string | null;
  createdAt: string | null;
  contact: Contact | null;
}

interface ActivityListProps {
  activities: ActivityWithContact[];
}

const methodIcons: Record<string, string> = {
  call: '📞',
  email: '✉️',
  text: '💬',
};

const methodLabels: Record<string, string> = {
  call: 'Call',
  email: 'Email',
  text: 'Text',
};

export function ActivityList({ activities }: ActivityListProps) {
  if (activities.length === 0) {
    return (
      <p className="text-gray-500 text-center py-4">
        No activity recorded yet. Log your first interaction above.
      </p>
    );
  }

  const getContactName = (contact: Contact | null) => {
    if (!contact) return null;
    return [contact.firstName, contact.lastName].filter(Boolean).join(' ') || null;
  };

  return (
    <div className="space-y-4">
      {activities.map((activity) => {
        const contactName = getContactName(activity.contact);
        return (
          <div
            key={activity.id}
            className="border-l-2 border-blue-200 pl-4 py-2"
          >
            <div className="flex items-center flex-wrap gap-2 text-sm text-gray-500 mb-1">
              <span>{methodIcons[activity.contactMethod] || '📝'}</span>
              <span className="font-medium text-gray-700">
                {methodLabels[activity.contactMethod] || activity.contactMethod}
              </span>
              {contactName && (
                <>
                  <span>with</span>
                  <span className="font-medium text-gray-700">{contactName}</span>
                </>
              )}
              <span>•</span>
              <span>
                {activity.createdAt
                  ? new Date(activity.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : 'Unknown date'}
              </span>
            </div>
            <p className="text-gray-800 whitespace-pre-wrap">{activity.notes}</p>
          </div>
        );
      })}
    </div>
  );
}
