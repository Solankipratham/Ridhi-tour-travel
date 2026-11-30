Vehicle images
==============

Real vehicle photos come from the database (Admin -> Fleet -> Image URLs or
uploads) and always take priority.

This folder contains clean category illustrations used only when a vehicle has
no stored photo:

  sedan.svg             sedan / hatchback fallback
  suv.svg               SUV fallback
  urbania.svg           Force Urbania fallback
  tempo-traveller.svg   Tempo Traveller fallback
  mini-bus.svg          Mini Bus fallback
  luxury-bus.svg        Luxury Bus / coach fallback
  sleeper-bus.svg       Sleeper Bus fallback
  default.svg           last-resort fallback

To use a real photo instead, either add its absolute https URL in Admin ->
Fleet, upload it there to the fleet-media bucket, or replace the matching SVG
with a same-named JPG/WebP and update src/lib/vehicleImages.ts.
