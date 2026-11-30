import { useEffect, useState } from 'react';
import { ShieldCheck, KeyRound, Database, FileText, ExternalLink } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import type { AuditLog } from '@/types';
import { Alert, StatusBadge, PageLoader } from '@/components/ui';
import { timeAgo } from '@/lib/utils';
import { AdminHeader } from './AdminLayout';
import { SITE } from '@/lib/constants';

/**
 * Admin settings: environment/role transparency + audit trail.
 * Secrets are intentionally NOT shown here — they live only in Supabase
 * Edge Function secrets and can never be read by any client.
 */
export default function AdminSettings() {
  const { user, role, profile } = useAuth();
  const [audit, setAudit] = useState<AuditLog[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data }) => {
        if (!cancelled) setAudit((data as AuditLog[]) ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const envChecks = [
    { label: 'Supabase URL configured', ok: Boolean(import.meta.env.VITE_SUPABASE_URL) },
    { label: 'Anon key configured (RLS-protected)', ok: Boolean(import.meta.env.VITE_SUPABASE_ANON_KEY) },
    { label: 'Razorpay key ID configured', ok: Boolean(import.meta.env.VITE_RAZORPAY_KEY_ID) },
    { label: 'Service role key NOT exposed to browser', ok: !('VITE_SUPABASE_SERVICE_ROLE_KEY' in import.meta.env) },
    { label: 'Razorpay secret NOT exposed to browser', ok: !('VITE_RAZORPAY_KEY_SECRET' in import.meta.env) },
  ];

  return (
    <div className="space-y-6">
      <AdminHeader title="Settings" description="Environment health, role information and audit trail." />

      {/* Role info */}
      <section className="rounded-2xl border border-navy-100 bg-white p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <ShieldCheck size={17} className="text-gold-500" aria-hidden />
          <h2 className="font-display text-base font-semibold text-navy-950">Signed-in administrator</h2>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-navy-500">Name</dt>
            <dd className="font-medium text-navy-900">{profile?.full_name || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-navy-500">Role (from database)</dt>
            <dd className="font-medium capitalize text-navy-900">{role}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-navy-500">Email</dt>
            <dd className="truncate font-medium text-navy-900">{profile?.email ?? user?.email ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-navy-500">User ID</dt>
            <dd className="truncate font-mono text-xs text-navy-600">{user?.id ?? '—'}</dd>
          </div>
        </dl>
        <p className="mt-4 rounded-lg bg-navy-50 px-3.5 py-2.5 text-xs text-navy-600">
          Roles are stored in <code className="font-semibold">public.user_roles</code> and assigned
          only through the database. No client request can grant or escalate a role — every admin
          Edge Function re-reads it server-side.
        </p>
      </section>

      {/* Environment checks */}
      <section className="rounded-2xl border border-navy-100 bg-white p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <KeyRound size={17} className="text-gold-500" aria-hidden />
          <h2 className="font-display text-base font-semibold text-navy-950">Security checks</h2>
        </div>
        <ul className="space-y-2.5">
          {envChecks.map((c) => (
            <li key={c.label} className="flex items-center gap-2.5 text-sm">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${c.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
                aria-hidden
              >
                {c.ok ? '✓' : '!'}
              </span>
              <span className={c.ok ? 'text-navy-700' : 'font-semibold text-red-600'}>{c.label}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 rounded-lg border border-navy-100 bg-navy-50 p-4 text-xs text-navy-600">
          <p className="mb-1.5 font-semibold text-navy-900">Server-side secrets (never visible here)</p>
          <p>
            Supabase service role key, Fast2SMS API key, Razorpay key secret &amp; webhook secret,
            Resend API key and the auth-hook secret are stored exclusively in Supabase Edge
            Function secrets. If any of them leak, rotate them from the Supabase dashboard.
          </p>
        </div>
      </section>

      {/* Deployment info */}
      <section className="rounded-2xl border border-navy-100 bg-white p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <Database size={17} className="text-gold-500" aria-hidden />
          <h2 className="font-display text-base font-semibold text-navy-950">Deployment</h2>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-navy-500">Site URL</dt>
            <dd className="flex items-center gap-1.5 font-medium text-navy-900">
              <a href={SITE.url} target="_blank" rel="noopener noreferrer" className="hover:text-gold-700">
                {SITE.url}
              </a>
              <ExternalLink size={12} aria-hidden />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-navy-500">Environment</dt>
            <dd className="font-medium capitalize text-navy-900">{import.meta.env.MODE}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-navy-500">
          Before going live: run <code className="rounded bg-navy-50 px-1">npm test</code>,{' '}
          <code className="rounded bg-navy-50 px-1">npm run security:audit</code> and the secret
          scan, then switch Razorpay to live keys via Supabase secrets.
        </p>
      </section>

      {/* Audit log */}
      <section className="rounded-2xl border border-navy-100 bg-white p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <FileText size={17} className="text-gold-500" aria-hidden />
          <h2 className="font-display text-base font-semibold text-navy-950">Recent audit trail</h2>
        </div>

        {audit === null ? (
          <PageLoader label="Loading audit log" />
        ) : audit.length === 0 ? (
          <p className="text-sm text-navy-500">No audited actions yet.</p>
        ) : (
          <ul className="space-y-2">
            {audit.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-navy-50 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-navy-900">{a.action}</span>
                  <span className="ml-2 text-navy-500">
                    {a.entity_type}
                    {a.entity_id ? ` · ${a.entity_id.slice(0, 8)}…` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={a.actor_role === 'service_role' ? 'processed' : 'received'} />
                  <span className="text-navy-500">{a.actor_role}</span>
                  <span className="text-navy-500">{timeAgo(a.created_at)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Alert type="info">
        Admin security: sign out when finished, never share your session, and report any
        suspicious activity to the technical team immediately.
      </Alert>
    </div>
  );
}
