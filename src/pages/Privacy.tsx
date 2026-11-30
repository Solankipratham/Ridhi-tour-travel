import { LegalPage, H2, P, UL } from '@/components/LegalPage';

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      description="How Riddhi Tour & Travels collects, uses, stores and protects your personal data — including phone, email and booking information."
      path="/privacy-policy"
      lastUpdated="24 November 2026"
    >
      <H2>1. Who we are</H2>
      <P>
        Riddhi Tour &amp; Travels ("we", "us", "our") is a travel agency operating the website
        riddhitravels.in. This policy explains what personal data we collect and how we protect it.
      </P>

      <H2>2. Data we collect</H2>
      <UL
        items={[
          <> <strong>Account data:</strong> full name, verified mobile number, verified email address and profile image.</>,
          <> <strong>Booking data:</strong> traveller names, travel dates, pickup location, special requirements and notes.</>,
          <> <strong>Payment metadata:</strong> Razorpay order/payment identifiers, amount and status. We never see or store your card number, CVV or UPI PIN.</>,
          <> <strong>Technical data:</strong> IP address, browser type and basic usage events needed for security and rate limiting.</>,
        ]}
      />

      <H2>3. How we use your data</H2>
      <UL
        items={[
          'To create and secure your account (OTP verification).',
          'To process bookings, payments and refunds.',
          'To send booking notifications by SMS and/or email according to your preference — only to verified contact points.',
          'To provide trip support and respond to enquiries.',
          'To detect fraud, abuse and unauthorised access.',
        ]}
      />

      <H2>4. Legal basis</H2>
      <P>
        We process data to perform our contract with you (your booking), to comply with legal
        obligations (tax and invoicing), and — for marketing messages — with your consent, which
        you can withdraw at any time in Account → Settings.
      </P>

      <H2>5. Sharing</H2>
      <P>
        We share data only with: our payment partner (Razorpay), SMS and email delivery providers
        acting on our instructions, and government authorities where legally required. We never
        sell your personal data.
      </P>

      <H2>6. Storage and security</H2>
      <P>
        Data is stored in encrypted databases with row-level security, strict access controls and
        server-side secrets. Only staff who need it to serve you can access it, and administrative
        actions are logged in an audit trail.
      </P>

      <H2>7. Retention</H2>
      <P>
        Account data is kept while your account exists. Booking and financial records are retained
        for up to 8 years to meet tax requirements. Marketing consent data is kept until you
        withdraw it.
      </P>

      <H2>8. Your rights</H2>
      <P>
        You may access, correct or request deletion of your data, and export a copy of your
        bookings, by emailing bookings@riddhitravels.in. We respond within 30 days.
      </P>

      <H2>9. Cookies</H2>
      <P>
        We use strictly necessary storage to keep you signed in (session persistence). We do not
        use third-party advertising cookies.
      </P>

      <H2>10. Children</H2>
      <P>
        Our services are intended for adults booking travel. We do not knowingly create accounts
        for children under 18.
      </P>

      <H2>11. Changes</H2>
      <P>
        We will notify registered users of material changes by email. Continued use after the
        effective date constitutes acceptance.
      </P>
    </LegalPage>
  );
}
