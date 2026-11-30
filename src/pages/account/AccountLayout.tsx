import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard, Luggage, CalendarClock, History, UserRound, Pencil,
  Settings, HelpCircle, CreditCard, LogOut, ShieldCheck, Menu, X,
  Compass, ArrowUpRight, ArrowLeft, ChevronRight, CalendarCheck2,
  type LucideIcon,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Seo } from '@/components/Seo';
import { Avatar } from '@/components/Avatar';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

interface HeaderAction {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

interface HeaderMeta {
  label: string;
  title: string;
  description: string;
  action: HeaderAction;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Your account',
    items: [
      { to: '/account', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/account/bookings', label: 'My Bookings', icon: Luggage },
      { to: '/account/upcoming', label: 'Upcoming Trips', icon: CalendarClock },
      { to: '/account/history', label: 'Booking History', icon: History },
    ],
  },
  {
    label: 'Profile & preferences',
    items: [
      { to: '/account/profile', label: 'My Profile', icon: UserRound },
      { to: '/account/edit-profile', label: 'Edit Profile', icon: Pencil },
      { to: '/account/payments', label: 'Payments', icon: CreditCard },
      { to: '/account/settings', label: 'Settings', icon: Settings },
    ],
  },
  {
    label: 'Help',
    items: [
      { to: '/account/help', label: 'Help & Support', icon: HelpCircle },
    ],
  },
];

const HEADER_META: Array<{ match: (path: string) => boolean; meta: HeaderMeta }> = [
  {
    match: (path) => /^\/account\/bookings\/[^/]+$/.test(path),
    meta: {
      label: 'Booking details',
      title: 'Booking details',
      description: 'Review your itinerary, payment and status history.',
      action: { to: '/account/bookings', label: 'All bookings', shortLabel: 'Back', icon: ArrowLeft },
    },
  },
  {
    match: (path) => path === '/account',
    meta: {
      label: 'Overview',
      title: 'Dashboard',
      description: 'A clear view of your journeys, bookings and account activity.',
      action: { to: '/book', label: 'Book a ride', shortLabel: 'Book', icon: CalendarCheck2 },
    },
  },
  {
    match: (path) => path.startsWith('/account/bookings'),
    meta: {
      label: 'Your journeys',
      title: 'My Bookings',
      description: 'Track every package booking and travel enquiry in one place.',
      action: { to: '/book', label: 'Book a ride', shortLabel: 'Book', icon: CalendarCheck2 },
    },
  },
  {
    match: (path) => path.startsWith('/account/upcoming'),
    meta: {
      label: 'Your journeys',
      title: 'Upcoming Trips',
      description: 'See confirmed departures and the details you need before travel.',
      action: { to: '/book', label: 'Book a ride', shortLabel: 'Book', icon: CalendarCheck2 },
    },
  },
  {
    match: (path) => path.startsWith('/account/history'),
    meta: {
      label: 'Your journeys',
      title: 'Booking History',
      description: 'A complete, real-time record of your bookings and status changes.',
      action: { to: '/account/bookings', label: 'My bookings', shortLabel: 'Bookings', icon: Luggage },
    },
  },
  {
    match: (path) => path.startsWith('/account/edit-profile'),
    meta: {
      label: 'Profile',
      title: 'Edit Profile',
      description: 'Update your name, photo and notification preference.',
      action: { to: '/account/profile', label: 'My profile', shortLabel: 'Profile', icon: UserRound },
    },
  },
  {
    match: (path) => path.startsWith('/account/profile'),
    meta: {
      label: 'Profile',
      title: 'My Profile',
      description: 'Manage the details used on your bookings and receipts.',
      action: { to: '/account/edit-profile', label: 'Edit profile', shortLabel: 'Edit', icon: Pencil },
    },
  },
  {
    match: (path) => path.startsWith('/account/payments'),
    meta: {
      label: 'Account',
      title: 'Payments',
      description: 'Review secure transactions recorded against your bookings.',
      action: { to: '/account/bookings', label: 'My bookings', shortLabel: 'Bookings', icon: Luggage },
    },
  },
  {
    match: (path) => path.startsWith('/account/settings'),
    meta: {
      label: 'Account',
      title: 'Settings',
      description: 'Manage verified contacts, notifications and sign-in security.',
      action: { to: '/account/profile', label: 'My profile', shortLabel: 'Profile', icon: UserRound },
    },
  },
  {
    match: (path) => path.startsWith('/account/help'),
    meta: {
      label: 'Support',
      title: 'Help & Support',
      description: 'Find answers and reach our travel team using real contact details.',
      action: { to: '/account/bookings', label: 'My bookings', shortLabel: 'Bookings', icon: Luggage },
    },
  },
];

function headerMetaFor(path: string): HeaderMeta {
  return HEADER_META.find((item) => item.match(path))?.meta ?? {
    label: 'Account',
    title: 'My Account',
    description: 'Manage your Riddhi Tour & Travels account.',
    action: { to: '/account', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  };
}

function SidebarContent({ onNavigate, onClose }: { onNavigate: () => void; onClose?: () => void }) {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const verified = Boolean(profile?.email_verified || profile?.phone_verified);
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Your account';

  const handleSignOut = async () => {
    onNavigate();
    await signOut();
    navigate('/');
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-portal-surface">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-lg text-portal-muted transition-colors hover:bg-portal-bg hover:text-portal-ink"
          aria-label="Close account navigation"
        >
          <X size={19} aria-hidden />
        </button>
      )}

      <div className="shrink-0 border-b border-portal-line bg-portal-surface p-4 pr-12 lg:pr-4">
        <div className="flex items-center gap-3">
          <Avatar
            src={profile?.avatar_url}
            userId={user?.id}
            fullName={profile?.full_name}
            email={profile?.email ?? user?.email}
            size={42}
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-portal-ink">{displayName}</p>
            <p className="truncate text-xs text-portal-muted">{profile?.email ?? user?.email ?? ''}</p>
          </div>
        </div>
        <span className={cn('mt-3', verified ? 'portal-badge-verified' : 'portal-badge-pending')}>
          <ShieldCheck size={12} aria-hidden />
          {verified ? 'Verified account' : 'Verification pending'}
        </span>
      </div>

      <nav
        className="account-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4"
        aria-label="Customer account navigation"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[11px] font-semibold text-portal-muted">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) => cn(
                    'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-portal-accent-soft text-portal-ink'
                      : 'text-portal-muted hover:bg-portal-bg hover:text-portal-ink',
                  )}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span
                          aria-hidden
                          className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-portal-accent"
                        />
                      )}
                      <item.icon
                        size={18}
                        className={cn('shrink-0', isActive ? 'text-portal-accent' : 'text-portal-muted')}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-portal-line p-3">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-portal-muted transition-colors hover:bg-portal-bg hover:text-portal-ink"
        >
          <span className="inline-flex items-center gap-2.5">
            <Compass size={16} aria-hidden /> View website
          </span>
          <ArrowUpRight size={14} aria-hidden />
        </Link>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-portal-danger transition-colors hover:bg-portal-danger-soft"
        >
          <LogOut size={18} className="shrink-0" aria-hidden />
          Logout
        </button>
      </div>
    </div>
  );
}

export default function AccountLayout() {
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const scrollRef = useRef<HTMLElement | null>(null);
  const meta = headerMetaFor(location.pathname);
  const ActionIcon = meta.action.icon;

  // The account portal owns the viewport: the document itself never scrolls.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    html.classList.add('account-shell-open');
    body.classList.add('account-shell-open');
    return () => {
      html.classList.remove('account-shell-open');
      body.classList.remove('account-shell-open');
    };
  }, []);

  useEffect(() => {
    setDrawer(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  // Route changes reset the inner scroll container; hashes scroll to their
  // target inside the same container instead of moving the document.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    if (location.hash) {
      try {
        const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (target && container.contains(target)) {
          const top = target.getBoundingClientRect().top
            - container.getBoundingClientRect().top
            + container.scrollTop
            - 16;
          container.scrollTo({ top, behavior: 'smooth' });
          return;
        }
      } catch {
        // Malformed hashes fall through to the top of the page.
      }
    }
    container.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname, location.hash]);

  return (
    <div className="account-shell flex h-[100dvh] w-full flex-col overflow-hidden bg-portal-bg text-portal-ink">
      <Seo
        title="My Account"
        description="Manage your Riddhi Tour & Travels account, bookings and payments."
        path="/account"
        noindex
      />

      {/* The real public website navbar, shared with every marketing page. */}
      <Navbar />

      <div className="flex min-h-0 flex-1">
        <aside
          className="hidden w-[252px] shrink-0 border-r border-portal-line bg-portal-surface lg:block xl:w-[268px]"
          aria-label="Customer account sidebar"
        >
          <SidebarContent onNavigate={() => undefined} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="relative z-20 shrink-0 border-b border-portal-line bg-portal-surface px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawer(true)}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-portal-line text-portal-muted transition-colors hover:bg-portal-bg hover:text-portal-ink lg:hidden"
                  aria-label="Open account navigation"
                  aria-controls="account-mobile-nav"
                  aria-expanded={drawer}
                >
                  <Menu size={19} aria-hidden />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-portal-muted">
                    <span className="hidden sm:inline">Customer portal</span>
                    <ChevronRight size={12} className="hidden sm:block" aria-hidden />
                    <span className="truncate">{meta.label}</span>
                  </div>
                  <h1 className="portal-title mt-0.5 truncate">{meta.title}</h1>
                  <p className="hidden truncate text-[13px] leading-relaxed text-portal-muted md:block">
                    {meta.description}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Link
                  to="/account/help"
                  className="portal-btn-ghost hidden sm:inline-flex"
                >
                  <HelpCircle size={15} aria-hidden /> Need help?
                </Link>
                <Link to={meta.action.to} className="portal-btn-primary">
                  <ActionIcon size={15} aria-hidden />
                  <span className="hidden sm:inline">{meta.action.label}</span>
                  <span className="sm:hidden">{meta.action.shortLabel}</span>
                </Link>
              </div>
            </div>
          </header>

          {/* Only this region scrolls. The navbar, sidebar and header stay put. */}
          <main
            ref={scrollRef}
            id="account-main-content"
            className="account-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain bg-portal-bg"
          >
            <div className="mx-auto w-full max-w-[1440px] px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pt-7">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                <Outlet />
              </motion.div>
            </div>
          </main>
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close account navigation"
            className="absolute inset-0 bg-portal-ink/25 backdrop-blur-[2px]"
            onClick={() => setDrawer(false)}
          />
          <motion.div
            id="account-mobile-nav"
            className="absolute bottom-0 left-0 top-16 flex w-[min(88vw,20rem)] flex-col border-r border-portal-line bg-portal-surface shadow-float lg:hidden"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            transition={{ type: 'tween', duration: 0.22, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label="Customer account navigation"
          >
            <SidebarContent onNavigate={() => setDrawer(false)} onClose={() => setDrawer(false)} />
          </motion.div>
        </div>
      )}
    </div>
  );
}

/** Shared "no bookings yet" callout used across account pages. */
export function NoBookings() {
  return (
    <div className="portal-card flex flex-col items-center px-6 py-12 text-center">
      <div className="portal-empty-art">
        <Luggage size={28} aria-hidden />
      </div>
      <h2 className="portal-section-title">No bookings yet</h2>
      <p className="portal-copy mt-2 max-w-sm">
        When you book a trip, it will appear here with live status and payment details.
      </p>
      <Link to="/packages" className="portal-btn-primary mt-5">
        <Compass size={15} aria-hidden /> Explore packages
      </Link>
    </div>
  );
}
