import { LegalPage, H2, P, UL } from '@/components/LegalPage';

export default function CancellationRefund() {
  return (
    <LegalPage
      title="Cancellation and Refund Policy"
      description="Cancellation windows, refund percentages and timelines for Riddhi Tour & Travels bookings — plus how to request a cancellation."
      path="/cancellation-refund-policy"
      lastUpdated="24 November 2026"
    >
      <H2>1. How to cancel</H2>
      <P>
        Sign in and open <strong>Account → Bookings</strong>, select your booking and choose
        "Cancel booking", or contact us through the website with the booking reference
        shown in your confirmation. Cancellations are confirmed through your account and
        the contact method on record.
      </P>

      <H2>2. Cancellation windows and charges</H2>
      <UL
        items={[
          <><strong>15 or more days before travel:</strong> 100% refund of the amount paid.</>,
          <><strong>7 to 14 days before travel:</strong> 50% refund; 50% retained as cancellation charges.</>,
          <><strong>Less than 7 days before travel:</strong> non-refundable.</>,
          <><strong>No-show:</strong> non-refundable.</>,
          <><strong>After the tour has commenced:</strong> no refund for unused components.</>,
        ]}
      />
      <P>
        Some packages carry a non-refundable or flexible policy — the applicable tier is shown on
        the booking and the package page. Government taxes and permit fees already paid on your
        behalf may be deducted even where our charge is zero.
      </P>

      <H2>3. How refunds are processed</H2>
      <UL
        items={[
          'Refunds are issued to the original payment method through Razorpay.',
          'Card/net banking refunds settle in 5–7 working days; UPI refunds are usually faster.',
          'Bank charges, if any, are borne by us where the error is ours, otherwise by you.',
          'You will receive an email confirmation when the refund is initiated and, where supported, when it settles.',
        ]}
      />

      <H2>4. Changes instead of cancellation</H2>
      <P>
        One date change is free per booking when requested at least 15 days before travel,
        subject to availability and any fare difference. Changes requested inside 7 days are
        treated as cancellations and rebookings.
      </P>

      <H2>5. Cancellations by us</H2>
      <P>
        If we cancel a departure for any reason other than force majeure or your breach of these
        terms, you may choose an alternative date/package of equal value or a 100% refund. Force
        majeure (natural disasters, pandemic restrictions, government orders, strikes) refunds are
        limited to recoverable amounts from suppliers.
      </P>

      <H2>6. Refund disputes</H2>
      <P>
        If you believe a refund is short or missing, contact us through the website with your
        booking reference within 30 days of cancellation.
      </P>

      <H2>7. Chargebacks</H2>
      <P>
        Please contact us before initiating a chargeback. Payment disputes raised with your bank
        are investigated with Razorpay and may take up to 45 days to resolve.
      </P>
    </LegalPage>
  );
}
