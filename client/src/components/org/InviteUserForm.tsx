'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthUserContext';
// Remove the EmailService import

interface InviteUserFormProps {
  organizationId: string;
  organizationName: string;
  onSuccess?: () => void;
}

export function InviteUserForm({
  organizationId,  // Don't comment this out
  organizationName,
  onSuccess,
}: InviteUserFormProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const { user } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !user) return;

    setLoading(true);
    setMessage('');

    try {
      // This fetch code goes INSIDE handleSubmit
      const response = await fetch('/api/org/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: organizationId,
          organizationName: organizationName,
          email: email,
          role: role,
          invitedBy: user.id || user
        }),
      });

      const result = await response.json();

      if (result.success) {
        setMessage(`✅ Invitation sent to ${email}`);
        setEmail('');
        setTimeout(() => {
          onSuccess?.();
        }, 1500);
      } else {
        setMessage(`❌ Error: ${result.message || 'Failed to send invitation'}`);
      }
    } catch (error: unknown) {
      console.error('Invite error:', error);
      setMessage('❌ Failed to send invitation');
    } finally {
      setLoading(false);
    }
  };
  return (
    <div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Email Address
          </label>
          <input
            type="email"
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
            placeholder="user@example.com"
          />
        </div>

        <div>
          <label
            htmlFor="role"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
          >
            Role
          </label>
          <select
            id="role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
          >
            <option value="member">Member - Basic access</option>
            <option value="manager">Manager - Team management</option>
            <option value="admin">Admin - Full access</option>
          </select>
          <p className="mt-1 text-xs text-gray-500">
            {role === 'member' && 'Can view and manage their own data'}
            {role === 'manager' && 'Can manage team members and view reports'}
            {role === 'admin' && 'Full administrative access to organization'}
          </p>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                  fill="none"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Sending...
            </span>
          ) : (
            'Send Invitation'
          )}
        </button>
      </form>

      {message && (
        <div
          className={`mt-4 p-3 rounded-md transition-all ${
            message.includes('✅')
              ? 'bg-green-50 text-green-700 dark:bg-green-900 dark:text-green-200 border border-green-200'
              : 'bg-red-50 text-red-700 dark:bg-red-900 dark:text-red-200 border border-red-200'
          }`}
        >
          {message}
        </div>
      )}
    </div>
  );
}