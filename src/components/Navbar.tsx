import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Menu, X, LogOut, LayoutDashboard, ChevronDown, CalendarCheck2, Phone,
  UserRound, Luggage, History, Settings, ShieldCheck,
} from 'lucide-react';
import { NAV_LINKS, SITE } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { BrandLogo } from '@/components/BrandLogo';
import { Avatar } from '@/components/Avatar';

// Hidden from the navbar visually, but still rendered in the DOM.
const HIDDEN_NAV_PATHS = new Set(['/', '/packages', '/destinations']);

const ACCOUNT_MENU_LINKS = [
  { to: '/account', label: 'My Account', icon: LayoutDashboard },
  { to: '/account/bookings', label: 'My Bookings', icon: Luggage },
  { to: '/account/history', label: 'Booking History', icon: History },
  { to: '/account/profile', label: 'My Profile', icon: UserRound },
  { to: '/account/settings', label: 'Settings', icon: Settings },
] as const;

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, role, signOut } = useAuth();
  const isAdmin = role === 'admin' || role === 'super_admin';
  const verified = Boolean(profile?.email_verified || profile?.phone_verified);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  // Outside click, Escape, Tab-out and arrow keys keep the avatar menu
  // keyboard-accessible without leaving it open over account content.
  useEffect(() => {
    if (!accountOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setAccountOpen(false);
      document.querySelector<HTMLButtonElement>('[data-account-trigger]')?.focus();
    };
    const frame = window.requestAnimationFrame(() => {
      accountRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });

    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.cancelAnimationFrame(frame);
    };
  }, [accountOpen]);

  const handleSignOut = async () => {
    setAccountOpen(false);
    await signOut();
    navigate('/');
  };

  const closeMenu = () => setAccountOpen(false);

  const onAccountMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();

    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'),
    );
    if (items.length === 0) return;

    const active = document.activeElement as HTMLElement | null;
    const index = active ? items.indexOf(active) : -1;
    const next = event.key === 'ArrowDown'
      ? (index + 1) % items.length
      : (index <= 0 ? items.length - 1 : index - 1);
    items[next]?.focus();
  };

  return (
    <header
      className={cn(
        'relative z-50 w-full shrink-0 border-b transition-all duration-300',
        scrolled || open
          ? 'border-line bg-white/95 shadow-sm backdrop-blur-lg'
          : 'border-transparent bg-white',
      )}
    >
      <div className="container-site flex h-16 items-center justify-between gap-2 lg:h-[72px] lg:gap-3">
        <Link
          to="/"
          className="group flex min-w-0 items-center gap-3"
          aria-label={`${SITE.name} home`}
        >
          <BrandLogo
            size="md"
            tone="light"
            className="transition-transform group-hover:scale-105 sm:h-10 sm:max-w-[4rem] lg:h-11 lg:max-w-[4.25rem]"
          />
          <span className="hidden min-w-0 leading-tight sm:block">
            <span className="block truncate font-display text-[15px] font-semibold tracking-tight text-portal-ink sm:text-base lg:text-lg">
              Riddhi <span className="text-gold-700">Tour &amp; Travels</span>
            </span>
            <span className="mt-1 hidden text-[9px] font-semibold uppercase leading-none tracking-[0.18em] text-portal-muted lg:block">
              New Ranip · Ahmedabad
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}


              
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors',
                  HIDDEN_NAV_PATHS.has(link.to) && 'hidden',
                  isActive
                    ? 'bg-navy-50 text-portal-ink'
                    : 'text-portal-muted hover:bg-navy-50 hover:text-portal-ink',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            to="/contact"
            className="btn-nav hidden text-portal-ink hover:bg-navy-50 lg:inline-flex"
          >
            <Phone size={15} className="shrink-0 text-gold-500" aria-hidden />
            Call us
          </Link>

          <Link
            to="/book"
            className="btn-nav hidden bg-gold-400 text-portal-ink shadow-sm hover:bg-gold-300 md:inline-flex"
          >
            <CalendarCheck2 size={15} aria-hidden /> Book a Ride
          </Link>

          <button
            type="button"
            className="icon-btn xl:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>

          {user ? (
            <div ref={accountRef} className="relative">
              <button
                type="button"
                data-account-trigger
                onClick={() => setAccountOpen((value) => !value)}
                className="btn-nav max-w-[14rem] rounded-lg border border-portal-line bg-white px-1.5 text-portal-ink hover:border-portal-accent/40 hover:bg-portal-bg sm:px-2.5"
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
              >
                <Avatar
                  src={profile?.avatar_url}
                  userId={user.id}
                  fullName={profile?.full_name}
                  email={profile?.email ?? user.email}
                  size={28}
                />
                <span className="hidden max-w-[7rem] truncate text-[13px] font-semibold leading-none sm:inline">
                  {profile?.full_name || 'My Account'}
                </span>
                <ChevronDown
                  size={14}
                  aria-hidden
                  className={cn('hidden shrink-0 transition-transform sm:block', accountOpen && 'rotate-180')}
                />
              </button>

              {accountOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.16 }}
                  className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(19rem,calc(100vw-2rem))] origin-top-right overflow-hidden rounded-2xl border border-line bg-white shadow-card-hover"
                  role="menu"
                  aria-label="Account menu"
                  onKeyDown={onAccountMenuKeyDown}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setAccountOpen(false);
                    }
                  }}
                >
                    {/* Real Supabase identity summary */}
                    <div className="flex items-center gap-3 border-b border-portal-line bg-portal-bg px-4 py-3.5">
                      <Avatar
                        src={profile?.avatar_url}
                        userId={user.id}
                        fullName={profile?.full_name}
                        email={profile?.email ?? user.email}
                        size={44}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-portal-ink">
                          {profile?.full_name || 'Welcome, traveller'}
                        </p>
                        <p className="truncate text-xs text-portal-muted">{profile?.email ?? user.email ?? 'No email'}</p>
                        <p className={cn(
                          'mt-1 inline-flex items-center gap-1 text-[11px] font-semibold',
                          verified ? 'text-emerald-600' : 'text-amber-600',
                        )}
                        >
                          <ShieldCheck size={12} aria-hidden />
                          {verified ? 'Verified account' : 'Verification pending'}
                        </p>
                      </div>
                    </div>

                    <div className="max-h-[min(60vh,22rem)] overflow-y-auto py-1.5">
                      {ACCOUNT_MENU_LINKS.map(({ to, label, icon: Icon }) => (
                        <Link
                          key={label}
                          to={to}
                          onClick={closeMenu}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] font-medium text-portal-ink transition-colors hover:bg-portal-bg hover:text-portal-accent focus-visible:bg-portal-bg"
                          role="menuitem"
                        >
                          <Icon size={15} className="shrink-0 text-portal-muted" aria-hidden />
                          <span className="truncate">{label}</span>
                        </Link>
                      ))}

                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={closeMenu}
                          className="flex items-center gap-2.5 border-t border-portal-line px-4 py-2.5 text-[13px] font-medium text-portal-ink transition-colors hover:bg-portal-bg"
                          role="menuitem"
                        >
                          <LayoutDashboard size={15} className="shrink-0 text-portal-muted" aria-hidden />
                          Admin Panel
                        </Link>
                      )}
                    </div>

                    <div className="border-t border-portal-line">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-[13px] font-semibold text-portal-danger transition-colors hover:bg-portal-danger-soft focus-visible:bg-portal-danger-soft"
                      >
                        <LogOut size={15} className="shrink-0" aria-hidden /> Logout
                      </button>
                    </div>
                </motion.div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="btn-nav border border-line bg-white text-navy-900 hover:border-navy-400 hover:bg-navy-50"
            >
              <UserRound size={15} aria-hidden />
              <span className="hidden sm:inline">Login / Register</span>
              <span className="sm:hidden">Login</span>
            </Link>
          )}

        </div>
      </div>

      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="absolute left-0 right-0 top-full z-40 max-h-[calc(100dvh-64px)] overflow-y-auto border-t border-line bg-white shadow-float xl:hidden"
          >
            <nav className="container-site flex flex-col gap-1 py-4" aria-label="Mobile navigation">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'rounded-xl px-3 py-3 text-sm font-semibold',
                      HIDDEN_NAV_PATHS.has(link.to) && 'hidden',
                      isActive ? 'bg-navy-50 text-portal-ink' : 'text-portal-ink hover:bg-navy-50',
                    )
                  }
                >
                  {link.label}
                </NavLink>
              ))}

              <div className="mt-3 flex flex-col gap-2 border-t border-line pt-4">
                <Link to="/book" className="btn-gold justify-start">
                  <CalendarCheck2 size={16} aria-hidden /> Book a Ride
                </Link>
                <Link to="/track" className="btn-outline justify-start">Track Booking</Link>
                {user ? (
                  <>
                    <div className="mb-1 flex items-center gap-3 rounded-xl bg-portal-bg px-3 py-3">
                      <Avatar
                        src={profile?.avatar_url}
                        userId={user.id}
                        fullName={profile?.full_name}
                        email={profile?.email ?? user.email}
                        size={40}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-portal-ink">
                          {profile?.full_name || 'My Account'}
                        </p>
                        <p className="truncate text-xs text-portal-muted">{profile?.email ?? user.email}</p>
                      </div>
                    </div>
                    {ACCOUNT_MENU_LINKS.map(({ to, label }) => (
                      <Link key={to} to={to} className="btn-outline justify-start">{label}</Link>
                    ))}
                    <Link to="/account/upcoming" className="btn-outline justify-start">Upcoming Trips</Link>
                    <Link to="/account/edit-profile" className="btn-outline justify-start">Edit Profile</Link>
                    <Link to="/account/help" className="btn-outline justify-start">Help &amp; Support</Link>
                    {isAdmin && <Link to="/admin" className="btn-outline justify-start">Admin Panel</Link>}
                    <button type="button" className="btn-ghost justify-start text-portal-danger" onClick={() => void handleSignOut()}>
                      <LogOut size={15} aria-hidden /> Logout
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className="btn-outline justify-start">Login</Link>
                    <Link to="/register" className="btn-outline justify-start">Register</Link>
                  </>
                )}
                <Link to="/contact" className="btn-outline justify-start">
                  <Phone size={16} aria-hidden /> Call us
                </Link>
              </div>
            </nav>
        </motion.div>
      )}
    </header>
  );
}
