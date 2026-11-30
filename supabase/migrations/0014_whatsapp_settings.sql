-- Central WhatsApp enquiry settings.
-- A single WhatsApp Business destination is used by every public enquiry CTA.
-- It is seeded blank: admins add the real business number in Admin → Content →
-- Business settings (or via VITE_WHATSAPP_BUSINESS_NUMBER) and the buttons
-- switch from "coming soon" to live wa.me links without a code change.
-- The published personal numbers are tel: links only on Contact and in the
-- footer; their old WhatsApp settings rows are removed here.

delete from public.business_settings
where key in (
  'whatsapp_primary',
  'whatsapp_secondary',
  'whatsapp_primary_name',
  'whatsapp_secondary_name',
  'whatsapp_default',
  'whatsapp_contact_choice'
);

insert into public.business_settings (key, value, is_public)
values
  ('whatsapp_business_number', '', true),
  ('whatsapp_floating_enabled', 'true', true)
on conflict (key) do nothing;
