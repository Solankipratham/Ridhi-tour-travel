import { Suspense, lazy, useEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PageLoader } from '@/components/ui';
import { PageTransition } from '@/components/motion/PageTransition';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SettingsProvider } from '@/context/SettingsContext';
import { FloatingWhatsApp } from '@/components/FloatingWhatsApp';
import { MobileStickyCta } from '@/components/MobileStickyCta';

// Route-level code splitting
const Home = lazy(() => import('@/pages/Home'));
const About = lazy(() => import('@/pages/About'));
const Packages = lazy(() => import('@/pages/Packages'));
const DomesticTours = lazy(() => import('@/pages/DomesticTours'));
const InternationalTours = lazy(() => import('@/pages/InternationalTours'));
const Destinations = lazy(() => import('@/pages/Destinations'));
const PackageDetails = lazy(() => import('@/pages/PackageDetails'));
const Contact = lazy(() => import('@/pages/Contact'));
const FAQ = lazy(() => import('@/pages/FAQ'));
const Privacy = lazy(() => import('@/pages/Privacy'));
const Terms = lazy(() => import('@/pages/Terms'));
const CancellationRefund = lazy(() => import('@/pages/CancellationRefund'));
const NotFound = lazy(() => import('@/pages/NotFound'));

const Booking = lazy(() => import('@/pages/Booking'));
const BookingConfirmation = lazy(() => import('@/pages/BookingConfirmation'));
const TrackBooking = lazy(() => import('@/pages/TrackBooking'));
const Fleet = lazy(() => import('@/pages/Fleet'));
const VehicleDetails = lazy(() => import('@/pages/VehicleDetails'));
const Corporate = lazy(() => import('@/pages/Corporate'));
const Gallery = lazy(() => import('@/pages/Gallery'));
const Reviews = lazy(() => import('@/pages/Reviews'));

const Login = lazy(() => import('@/pages/auth/Login'));
const VerifyOtp = lazy(() => import('@/pages/auth/VerifyOtp'));
const Register = lazy(() => import('@/pages/auth/Register'));
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'));
const AcceptInvitation = lazy(() => import('@/pages/auth/AcceptInvitation'));

const AccountLayout = lazy(() => import('@/pages/account/AccountLayout'));
const AccountOverview = lazy(() => import('@/pages/account/Overview'));
const AccountProfile = lazy(() => import('@/pages/account/Profile'));
const AccountBookings = lazy(() => import('@/pages/account/Bookings'));
const AccountHistory = lazy(() => import('@/pages/account/History'));
const BookingDetail = lazy(() => import('@/pages/account/BookingDetail'));
const AccountPayments = lazy(() => import('@/pages/account/Payments'));
const AccountSettings = lazy(() => import('@/pages/account/Settings'));
const AccountChangeEmail = lazy(() => import('@/pages/account/ChangeEmail'));
const AccountSecurity = lazy(() => import('@/pages/account/Security'));
const AccountUpcoming = lazy(() => import('@/pages/account/Upcoming'));
const AccountHelp = lazy(() => import('@/pages/account/Help'));

const AdminLogin = lazy(() => import('@/pages/admin/AdminLogin'));
const AdminResetPassword = lazy(() => import('@/pages/admin/AdminResetPassword'));
const AdminLayout = lazy(() => import('@/pages/admin/AdminLayout'));
const AdminDashboard = lazy(() => import('@/pages/admin/Dashboard'));
const AdminBookings = lazy(() => import('@/pages/admin/Bookings'));
const AdminPackages = lazy(() => import('@/pages/admin/Packages'));
const AdminDestinations = lazy(() => import('@/pages/admin/Destinations'));
const AdminCustomers = lazy(() => import('@/pages/admin/Customers'));
const AdminEnquiries = lazy(() => import('@/pages/admin/Enquiries'));
const AdminPayments = lazy(() => import('@/pages/admin/Payments'));
const AdminNotifications = lazy(() => import('@/pages/admin/Notifications'));
const AdminSettings = lazy(() => import('@/pages/admin/Settings'));
const AdminTripBookings = lazy(() => import('@/pages/admin/TripBookings'));
const AdminFleet = lazy(() => import('@/pages/admin/Fleet'));
const AdminDrivers = lazy(() => import('@/pages/admin/Drivers'));
const AdminCorporate = lazy(() => import('@/pages/admin/Corporate'));
const AdminPricing = lazy(() => import('@/pages/admin/Pricing'));
const AdminGallery = lazy(() => import('@/pages/admin/Gallery'));
const AdminReviews = lazy(() => import('@/pages/admin/Reviews'));
const AdminBookingServices = lazy(() => import('@/pages/admin/BookingServices'));
const AdminContent = lazy(() => import('@/pages/admin/Content'));
const AdminFaqs = lazy(() => import('@/pages/admin/Faqs'));
const AdminHomeFares = lazy(() => import('@/pages/admin/HomeFares'));
const AdminReports = lazy(() => import('@/pages/admin/Reports'));
const AdminUsers = lazy(() => import('@/pages/admin/Users'));
const AdminActivity = lazy(() => import('@/pages/admin/Activity'));
const AdminEmailLogs = lazy(() => import('@/pages/admin/EmailLogs'));

/** Public chrome for marketing pages. */
function PublicLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      {/* Keyed by pathname so every route change replays the entrance, while
          query-string-only updates keep the same mounted page. */}
      <main key={pathname} className="flex-1 pb-20 md:pb-0">
        <PageTransition>{children}</PageTransition>
      </main>
      <Footer />
      <MobileStickyCta />
      <FloatingWhatsApp />
    </div>
  );
}

/**
 * Single scroll controller for every route (public, account and admin).
 *
 * - New page  → scroll to its top, or to the `#anchor` when one is present.
 * - In-page anchor with the same path → follow the hash only.
 * - Query-only changes (filters, tabs) → scroll untouched.
 * - Browser back/forward → restore the position that page was left at.
 *
 * Scroll state is remembered per `pathname + search` so history navigation
 * feels native without breaking React Router's push/pop model.
 */
function ScrollManager() {
  const { pathname, search, hash } = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const previous = useRef<string | null>(null);

  useEffect(() => {
    const route = `${pathname}${search}`;
    const before = previous.current;

    // The browser has not moved yet, so scrollY still belongs to the page we
    // are leaving — remember it before overriding the viewport.
    if (before !== null) positions.current.set(before, window.scrollY);
    previous.current = route;

    const scrollToHash = () => {
      if (!hash) return false;
      const target = document.querySelector(hash);
      if (!target) return false;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    };

    // Same page (hash or query update): never reset the viewport.
    if (before === route) {
      if (hash) scrollToHash();
      return;
    }

    if (navigationType === 'POP') {
      const saved = positions.current.get(route);
      if (saved !== undefined) {
        window.scrollTo({ top: saved, left: 0, behavior: 'auto' });
        return;
      }
    }

    if (scrollToHash()) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search, hash, navigationType]);

  return null;
}

/** Requires a signed-in customer. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || profileLoading) return <PageLoader label="Checking your session" />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

/**
 * Admin gate. The role is read from the DATABASE via AuthContext (which
 * queries user_roles with the user's own JWT — RLS allows reading only your
 * own row). Client-side gating is UX only: every admin Edge Function
 * independently re-checks the role server-side, and all admin tables are
 * protected by RLS.
 */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, role, loading, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || profileLoading) return <PageLoader label="Verifying permissions" />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (role !== 'admin' && role !== 'super_admin') {
    return <Navigate to="/admin/login" replace state={{ denied: true, from: location.pathname }} />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      {/* Respect `prefers-reduced-motion`: transform-based motion is dropped
          site-wide while opacity fades remain. */}
      <MotionConfig reducedMotion="user">
      <AuthProvider>
        <SettingsProvider>
        <ErrorBoundary>
          <ScrollManager />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* ---- Auth (no public chrome) ---- */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/verify-otp" element={<VerifyOtp />} />
              {/* Recovery + invitation landings: the session arrives in the URL
                  hash, so these must be reachable WITHOUT a session first. */}
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/accept-invitation" element={<AcceptInvitation />} />

              {/* ---- Admin (independent chrome + independent login) ---- */}
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route path="/admin/reset-password" element={<AdminResetPassword />} />
              <Route
                path="/admin"
                element={
                  <RequireAdmin>
                    <AdminLayout />
                  </RequireAdmin>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="bookings" element={<AdminBookings />} />
                <Route path="packages" element={<AdminPackages />} />
                <Route path="destinations" element={<AdminDestinations />} />
                <Route path="customers" element={<AdminCustomers />} />
                <Route path="enquiries" element={<AdminEnquiries />} />
                <Route path="payments" element={<AdminPayments />} />
                <Route path="notifications" element={<AdminNotifications />} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="trip-bookings" element={<AdminTripBookings />} />
                <Route path="fleet" element={<AdminFleet />} />
                <Route path="drivers" element={<AdminDrivers />} />
                <Route path="corporate" element={<AdminCorporate />} />
                <Route path="pricing" element={<AdminPricing />} />
                <Route path="gallery" element={<AdminGallery />} />
                <Route path="reviews" element={<AdminReviews />} />
                <Route path="booking-services" element={<AdminBookingServices />} />
                <Route path="content" element={<AdminContent />} />
                <Route path="faqs" element={<AdminFaqs />} />
                <Route path="home-fares" element={<AdminHomeFares />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="activity" element={<AdminActivity />} />
                <Route path="email-logs" element={<AdminEmailLogs />} />
              </Route>

              {/* ---- Customer account ---- */}
              <Route
                path="/account"
                element={
                  <RequireAuth>
                    <AccountLayout />
                  </RequireAuth>
                }
              >
                <Route index element={<AccountOverview />} />
                <Route path="bookings" element={<AccountBookings />} />
                <Route path="bookings/:id" element={<BookingDetail />} />
                <Route path="upcoming" element={<AccountUpcoming />} />
                <Route path="history" element={<AccountHistory />} />
                <Route path="profile" element={<AccountProfile />} />
                <Route path="edit-profile" element={<AccountProfile />} />
                <Route path="payments" element={<AccountPayments />} />
                <Route path="settings" element={<AccountSettings />} />
                <Route path="change-email" element={<AccountChangeEmail />} />
                <Route path="security" element={<AccountSecurity />} />
                <Route path="help" element={<AccountHelp />} />
              </Route>

              {/* ---- Public site ---- */}
              <Route
                path="/"
                element={
                  <PublicLayout>
                    <Home />
                  </PublicLayout>
                }
              />
              {[
                { path: '/book', el: <Booking /> },
                { path: '/booking/confirmation', el: <BookingConfirmation /> },
                { path: '/track', el: <TrackBooking /> },
                { path: '/fleet', el: <Fleet /> },
                { path: '/fleet/sedan', el: <Fleet categorySlug="sedan" /> },
                { path: '/fleet/suv', el: <Fleet categorySlug="suv" /> },
                { path: '/fleet/urbania', el: <Fleet categorySlug="urbania" /> },
                { path: '/fleet/tempo-traveller', el: <Fleet categorySlug="tempo-traveller" /> },
                { path: '/fleet/minibus', el: <Fleet categorySlug="minibus" /> },
                { path: '/fleet/luxury-bus', el: <Fleet categorySlug="luxury-bus" /> },
                { path: '/fleet/luxury-coaches', el: <Fleet categorySlug="luxury-coaches" /> },
                { path: '/fleet/sleeper-bus', el: <Fleet categorySlug="sleeper-bus" /> },
                { path: '/fleet/:slug', el: <VehicleDetails /> },
                { path: '/corporate', el: <Corporate /> },
                { path: '/gallery', el: <Gallery /> },
                { path: '/reviews', el: <Reviews /> },
                { path: '/about', el: <About /> },
                { path: '/packages', el: <Packages /> },
                { path: '/domestic-tours', el: <DomesticTours /> },
                { path: '/international-tours', el: <InternationalTours /> },
                { path: '/destinations', el: <Destinations /> },
                { path: '/packages/:slug', el: <PackageDetails /> },
                { path: '/contact', el: <Contact /> },
                { path: '/faq', el: <FAQ /> },
                { path: '/privacy-policy', el: <Privacy /> },
                { path: '/terms-and-conditions', el: <Terms /> },
                { path: '/cancellation-refund-policy', el: <CancellationRefund /> },
              ].map(({ path, el }) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <PublicLayout>
                      {el}
                    </PublicLayout>
                  }
                />
              ))}

              <Route
                path="*"
                element={
                  <PublicLayout>
                    <NotFound />
                  </PublicLayout>
                }
              />
            </Routes>
          </Suspense>
        </ErrorBoundary>
        </SettingsProvider>
      </AuthProvider>
      </MotionConfig>
    </BrowserRouter>
  );
}

export default App;
