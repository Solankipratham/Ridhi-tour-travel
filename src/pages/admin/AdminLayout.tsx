import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard, Luggage, Package, MapPin, Users, CreditCard,
  Bell, Settings, LogOut, ShieldCheck, ExternalLink, Menu, X, Search,
  CarFront, UserRound, BriefcaseBusiness, Tags, Images, Star, FileText,
  Route, ChevronRight, CalendarCheck2, BarChart3, HelpCircle, CircleDollarSign, Inbox,
  ChevronDown, PanelLeftClose, PanelLeftOpen, History, Mail,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

interface NavItem { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean }
const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Bookings & enquiries',
    items: [
      { to: '/admin/trip-bookings', label: 'Ground bookings', icon: Luggage },
      { to: '/admin/enquiries', label: 'Website enquiries', icon: Inbox },
      { to: '/admin/bookings', label: 'Package bookings', icon: Route },
      { to: '/admin/payments', label: 'Payments', icon: CreditCard },
    ],
  },
  {
    label: 'Fleet & vehicles',
    items: [
      { to: '/admin/fleet', label: 'Fleet', icon: CarFront },
      { to: '/admin/drivers', label: 'Drivers', icon: UserRound },
    ],
  },
  {
    label: 'Customers',
    items: [
      { to: '/admin/customers', label: 'Customers', icon: Users },
      { to: '/admin/users', label: 'User accounts', icon: UserRound },
      { to: '/admin/activity', label: 'Activity timeline', icon: History },
      { to: '/admin/corporate', label: 'Corporate clients', icon: BriefcaseBusiness },
    ],
  },
  {
    label: 'Services & packages',
    items: [
      { to: '/admin/booking-services', label: 'Booking services', icon: CalendarCheck2 },
      { to: '/admin/packages', label: 'Tour packages', icon: Package },
      { to: '/admin/destinations', label: 'Destinations', icon: MapPin },
      { to: '/admin/home-fares', label: 'Home fares', icon: CircleDollarSign },
      { to: '/admin/pricing', label: 'Pricing', icon: Tags },
    ],
  },
  {
    label: 'Content & settings',
    items: [
      { to: '/admin/gallery', label: 'Gallery', icon: Images },
      { to: '/admin/reviews', label: 'Reviews', icon: Star },
      { to: '/admin/content', label: 'Website content', icon: FileText },
      { to: '/admin/faqs', label: 'FAQs', icon: HelpCircle },
      { to: '/admin/notifications', label: 'Notifications', icon: Bell },
      { to: '/admin/email-logs', label: 'Email logs', icon: Mail },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const navItems = NAV_GROUPS.flatMap((group) => group.items);

export default function AdminLayout() {
  const { profile, role, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('riddhi-admin-nav-collapsed') === '1'; }
    catch { return false; }
  });
  const [query, setQuery] = useState('');
  const [newEnquiries, setNewEnquiries] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  // The admin shell owns the viewport: the document itself must never scroll.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const previousHtml = html.style.overflow;
    const previousBody = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = previousHtml;
      body.style.overflow = previousBody;
    };
  }, []);

  useEffect(() => {
    setDrawer(false);
    setProfileOpen(false);
    setQuery('');
  }, [location.pathname]);

  useEffect(() => {
    try { localStorage.setItem('riddhi-admin-nav-collapsed', collapsed ? '1' : '0'); }
    catch { /* private mode — preference is not essential */ }
  }, [collapsed]);

  useEffect(() => {
    if (!drawer && !profileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setDrawer(false);
      setProfileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer, profileOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [profileOpen]);

  useEffect(() => {
    let cancelled = false;
    supabase.from('trip_bookings').select('id', { count: 'exact', head: true }).eq('status', 'new_enquiry')
      .then(({ count }) => { if (!cancelled) setNewEnquiries(count ?? 0); });
    return () => { cancelled = true; };
  }, [location.pathname]);

  const onSignOut = async () => {
    setProfileOpen(false);
    await signOut();
    navigate('/admin/login');
  };

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_GROUPS;
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => item.label.toLowerCase().includes(q)),
    })).filter((group) => group.items.length > 0);
  }, [query]);

  const currentLabel = navItems.find((item) => (
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  ))?.label ?? 'Dashboard';

  const displayName = profile?.full_name || 'Administrator';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'AD';

  const navContent = (compact: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-4">
        <BrandLogo size="md" tone="dark" className="h-9" alt="Riddhi Admin" />
        {!compact && (
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-white">Riddhi <span className="text-gold-400">Admin</span></p>
            <p className="truncate text-[10px] uppercase tracking-[0.16em] text-navy-400">Operations console</p>
          </div>
        )}
      </div>

      <div className={cn('shrink-0 py-4', compact ? 'px-3' : 'px-4')}>
        {compact ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="grid h-10 w-full place-items-center rounded-xl border border-white/10 bg-white/5 text-navy-200 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Expand navigation and search"
            title="Search sections"
          >
            <Search size={17} aria-hidden />
          </button>
        ) : (
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" aria-hidden />
            <input
              className="admin-nav-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search sections…"
              aria-label="Search admin sections"
            />
          </div>
        )}
      </div>

      <nav className="admin-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-5" aria-label="Admin navigation">
        {groups.length === 0 && <p className="px-2 text-xs text-navy-400">No matching sections.</p>}
        {groups.map((group) => (
          <div key={group.label}>
            {!compact && (
              <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[0.18em] text-navy-400">{group.label}</p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={compact ? item.label : undefined}
                  className={({ isActive }) => cn(
                    'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200',
                    compact && 'justify-center px-0',
                    isActive
                      ? 'bg-white/10 text-white shadow-[inset_3px_0_0_#C9A96E]'
                      : 'text-navy-300 hover:bg-white/10 hover:text-white',
                  )}
                >
                  <item.icon size={18} className="shrink-0" aria-hidden />
                  {!compact && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                  {item.to === '/admin/trip-bookings' && newEnquiries > 0 && (
                    <span className={cn(
                      'grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[10px] font-bold text-navy-950',
                      compact && 'absolute right-1 top-1 h-4 min-w-4 px-0.5 text-[9px]',
                    )}
                    >
                      {newEnquiries > 9 ? '9+' : newEnquiries}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className={cn('shrink-0 border-t border-white/10 py-4', compact ? 'px-3' : 'px-4')}>
        {compact ? (
          <span className="grid h-10 w-full place-items-center rounded-xl bg-white/10 text-xs font-bold text-gold-300" title={displayName}>
            {initials}
          </span>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold text-gold-300">{initials}</span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{displayName}</p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-navy-400">
                  <ShieldCheck size={11} aria-hidden /> {role ?? 'admin'} access
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-navy-200 transition-colors hover:bg-white/10 hover:text-white"
            >
              <LogOut size={14} aria-hidden /> Sign out
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="admin-shell flex h-dvh w-full overflow-hidden bg-canvas text-ink">
      <Seo title="Admin" description="Riddhi Tour & Travels administration." path="/admin" noindex />

      <aside
        className={cn(
          'hidden shrink-0 border-r border-navy-800 bg-navy-950 text-white transition-[width] duration-300 ease-out lg:block',
          collapsed ? 'w-20' : 'w-[272px]',
        )}
        aria-label="Admin navigation"
      >
        {navContent(collapsed)}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-navy-700 transition-colors hover:bg-navy-50 lg:hidden"
              aria-label="Open admin navigation"
            >
              <Menu size={19} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-navy-700 transition-colors hover:bg-navy-50 lg:grid"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <Link to="/admin" className="hidden shrink-0 font-medium text-navy-500 transition-colors hover:text-navy-900 sm:inline">Admin</Link>
              <ChevronRight size={14} className="hidden shrink-0 text-navy-300 sm:inline" aria-hidden />
              <span className="truncate font-semibold text-navy-950">{currentLabel}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              to="/admin/trip-bookings"
              className="relative grid h-10 w-10 place-items-center rounded-xl text-navy-600 transition-colors hover:bg-navy-50 hover:text-navy-950"
              aria-label={newEnquiries > 0 ? `${newEnquiries} new ground enquiries` : 'Ground enquiries'}
              title="New enquiries"
            >
              <Bell size={18} aria-hidden />
              {newEnquiries > 0 && (
                <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold-400 px-0.5 text-[9px] font-bold text-navy-950">
                  {newEnquiries > 9 ? '9+' : newEnquiries}
                </span>
              )}
            </Link>

            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-navy-600 transition-colors hover:bg-navy-50 hover:text-navy-950 sm:inline-flex"
            >
              <ExternalLink size={15} aria-hidden /> View site
            </Link>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((value) => !value)}
                className="flex items-center gap-2 rounded-xl p-1.5 transition-colors hover:bg-navy-50"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Account menu"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy-950 text-[11px] font-bold text-gold-300">{initials}</span>
                <span className="hidden min-w-0 text-left lg:block">
                  <span className="block truncate text-xs font-semibold text-navy-950">{displayName}</span>
                  <span className="block text-[10px] uppercase tracking-wide text-navy-500">{role ?? 'admin'}</span>
                </span>
                <ChevronDown size={14} className={cn('hidden text-navy-400 transition-transform sm:block', profileOpen && 'rotate-180')} aria-hidden />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    role="menu"
                    className="admin-dropdown"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                  >
                    <div className="border-b border-line px-3 py-2.5">
                      <p className="truncate text-sm font-semibold text-navy-950">{displayName}</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-navy-500">
                        <ShieldCheck size={11} aria-hidden /> {role ?? 'admin'} access
                      </p>
                    </div>
                    <div className="p-1.5">
                      <Link to="/admin/settings" className="admin-menu-item" role="menuitem">
                        <Settings size={15} aria-hidden /> Settings
                      </Link>
                      <Link to="/" target="_blank" rel="noopener noreferrer" className="admin-menu-item sm:hidden" role="menuitem">
                        <ExternalLink size={15} aria-hidden /> View site
                      </Link>
                      <button type="button" onClick={() => void onSignOut()} className="admin-menu-item !text-red-600 hover:!bg-red-50" role="menuitem">
                        <LogOut size={15} aria-hidden /> Sign out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="admin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain" id="admin-main-content">
          <div className="mx-auto w-full max-w-[1600px] px-4 pb-12 pt-6 sm:px-6 lg:px-8">
            <Outlet />
          </div>
        </main>
      </div>

      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-[80] lg:hidden" role="presentation">
            <motion.div
              className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setDrawer(false)}
            />
            <motion.div
              className="absolute inset-y-0 left-0 flex h-full w-[288px] max-w-[86vw] flex-col bg-navy-950 shadow-float"
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.24, ease: 'easeOut' }}
              role="dialog"
              aria-modal="true"
              aria-label="Admin navigation"
            >
              <button
                type="button"
                onClick={() => setDrawer(false)}
                className="absolute right-3 top-4 z-10 grid h-9 w-9 place-items-center rounded-lg text-navy-300 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close admin navigation"
              >
                <X size={19} aria-hidden />
              </button>
              <div className="min-h-0 flex-1">{navContent(false)}</div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Reusable admin page header. */
export function AdminHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="admin-page-header mb-6 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-navy-950 sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 text-sm leading-relaxed text-navy-500">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
