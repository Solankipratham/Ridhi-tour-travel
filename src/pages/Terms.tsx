import { LegalPage, H2, P, UL } from '@/components/LegalPage';

export default function Terms() {
  return (
    <LegalPage
      title="Terms and Conditions"
      description="The terms governing use of riddhitravels.in, bookings, payments and travel services provided by Riddhi Tour & Travels."
      path="/terms-and-conditions"
      lastUpdated="24 November 2026"
    >
      <H2>1. Agreement</H2>
      <P>
        By using riddhitravels.in or making a booking, you agree to these terms. If you do not
        agree, please do not use the site.
      </P>

      <H2>2. Accounts</H2>
      <UL
        items={[
          'Login is OTP-based via your verified Indian mobile number or email.',
          'You are responsible for activity performed through your account.',
          'One person may hold one account; we may merge or suspend accounts created in bad faith.',
          'Providing false contact information may result in booking cancellation.',
        ]}
      />

      <H2>3. Bookings and pricing</H2>
      <P>
        All prices are in Indian Rupees (INR) and include taxes unless stated otherwise. A booking
        becomes a contract only after payment is verified by our payment partner. We reserve the
        right to cancel a booking where a clear pricing error is identified, with a full refund.
      </P>

      <H2>4. Payments</H2>
      <UL
        items={[
          'Payments are collected through Razorpay using UPI, cards, net banking or other methods enabled on your account.',
          'We never receive or store your card number or PIN.',
          'Booking status changes to "Paid" only after server-side verification of the payment.',
          'Any payment disputes must be reported within 48 hours of the transaction.',
        ]}
      />

      <H2>5. Traveller responsibilities</H2>
      <UL
        items={[
          'Carry valid government photo ID for every traveller, including children.',
          'International travellers must hold a valid passport and obtain the required visa.',
          'Arrive at departure points at the scheduled time; no-shows are non-refundable.',
          'Follow local laws and safety instructions from our guides and partners.',
        ]}
      />

      <H2>6. Itinerary changes</H2>
      <P>
        We may modify an itinerary for safety, weather, operational or force-majeure reasons.
        Where a material downgrade occurs, we will offer an alternative of equivalent value or a
        fair refund of the affected component.
      </P>

      <H2>7. Limitation of liability</H2>
      <P>
        To the maximum extent permitted by law, our liability for any claim arising out of a
        booking is limited to the amount you paid for that booking. We are not liable for
        indirect or consequential losses, or for disruptions caused by events beyond our control
        (weather, strikes, natural disasters, government actions).
      </P>

      <H2>8. Intellectual property</H2>
      <P>
        All content on riddhitravels.in — text, logos, design and photography — belongs to Riddhi
        Tour &amp; Travels or its licensors and may not be reproduced without written permission.
      </P>

      <H2>9. Governing law</H2>
      <P>
        These terms are governed by the laws of India, and disputes are subject to the exclusive
        jurisdiction of the courts in our registered place of business.
      </P>

      <H2>10. Contact</H2>
      <P>
        Questions about these terms: bookings@riddhitravels.in.
      </P>
    </LegalPage>
  );
}
