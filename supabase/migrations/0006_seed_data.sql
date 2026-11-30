-- ===========================================================================
-- 0006_seed_data.sql
-- Reference destinations and packages for Riddhi Tour & Travels.
-- Idempotent: safe to run more than once.
-- ===========================================================================

insert into public.destinations
  (slug, name, region, country, category, summary, description, image_url, attractions, featured, active, sort_order)
values
  ('goa', 'Goa', 'West India', 'India', 'domestic',
   'Golden beaches, Portuguese heritage and vibrant nightlife.',
   'Goa stretches along the Arabian Sea with a unique blend of Indian and Portuguese culture. From the calm north to the secluded south, it offers beach shacks, spice plantations, ancient churches and water sports.',
   'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=1200&q=80',
   array['Baga Beach','Basilica of Bom Jesus','Dudhsagar Falls','Anjuna Flea Market'], true, true, 1),

  ('kashmir-paradise', 'Kashmir', 'North India', 'India', 'domestic',
   'Snow-clad peaks, shikara rides and Mughal gardens.',
   'Kashmir, often called paradise on earth, captivates with Dal Lake houseboats, tulip gardens, and the snow-covered valleys of Gulmarg and Pahalgam.',
   'https://images.unsplash.com/photo-1566837945700-30057527ade0?w=1200&q=80',
   array['Dal Lake','Gulmarg Gondola','Shalimar Bagh','Pahalgam Valley'], true, true, 2),

  ('kerala-backwaters', 'Kerala Backwaters', 'South India', 'India', 'domestic',
   'Houseboat cruises through emerald backwater canals.',
   'Kerala''s backwaters are a network of lagoons, lakes and canals fringed by coconut palms. A houseboat stay in Alleppey is one of India''s most iconic experiences.',
   'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=1200&q=80',
   array['Alleppey Houseboats','Kumarakom Bird Sanctuary','Fort Kochi','Munnar Tea Gardens'], true, true, 3),

  ('rajasthan-heritage', 'Rajasthan Heritage', 'North India', 'India', 'domestic',
   'Forts, palaces and desert sunsets across the desert state.',
   'Rajasthan offers a royal trail through Jaipur, Udaipur, Jaisalmer and Jodhpur — grand forts, lake palaces, folk performances and Thar Desert camps.',
   'https://images.unsplash.com/photo-1477587458883-47145ed94245?w=1200&q=80',
   array['Amber Fort','Udaipur Lake Palace','Jaisalmer Sand Dunes','Mehrangarh Fort'], true, true, 4),

  ('andaman-islands', 'Andaman Islands', 'Bay of Bengal', 'India', 'domestic',
   'Coral reefs, pristine islands and scuba diving.',
   'The Andamans are India''s premier island destination — Radhanagar Beach, Havelock Island dives, and the historic Cellular Jail in Port Blair.',
   'https://images.unsplash.com/photo-1589176654273-6d9f9e5c7e2c?w=1200&q=80',
   array['Radhanagar Beach','Elephant Beach','Cellular Jail','Neil Island'], false, true, 5),

  ('manali-himalayas', 'Manali & Solang', 'Himachal Pradesh', 'India', 'domestic',
   'Mountain escapes, apple orchards and adventure sports.',
   'Manali is the gateway to the Himalayas — Rohtang Pass, Solang Valley paragliding, Hadimba temple and cosy cafés in Old Manali.',
   'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?w=1200&q=80',
   array['Rohtang Pass','Solang Valley','Old Manali','Hidimba Temple'], false, true, 6),

  ('dubai-luxury', 'Dubai', 'Middle East', 'UAE', 'international',
   'Futuristic skyline, desert safaris and world-class shopping.',
   'Dubai blends ultra-modern architecture with Arabian tradition — Burj Khalifa, Palm Jumeirah, desert safaris and gold souks.',
   'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1200&q=80',
   array['Burj Khalifa','Desert Safari','Dubai Mall','Palm Jumeirah'], true, true, 7),

  ('bali-indonesia', 'Bali', 'Southeast Asia', 'Indonesia', 'international',
   'Rice terraces, temples and tropical beaches.',
   'Bali is Indonesia''s island of the gods — Ubud rice terraces, Uluwatu clifftop temples, Nusa Penida day trips and vibrant Seminyak beaches.',
   'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80',
   array['Tegallalang Rice Terraces','Uluwatu Temple','Nusa Penida','Seminyak Beach'], true, true, 8),

  ('thailand-bangkok', 'Bangkok & Pattaya', 'Southeast Asia', 'Thailand', 'international',
   'Temples, street food and island beaches.',
   'Thailand pairs Bangkok''s Grand Palace and floating markets with Pattaya''s beaches and Phi Phi islands — value and variety for every traveller.',
   'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=1200&q=80',
   array['Grand Palace','Floating Market','Phi Phi Islands','Walking Street'], true, true, 9),

  ('singapore-malaysia', 'Singapore & Malaysia', 'Southeast Asia', 'Singapore', 'international',
   'City highlights of Singapore plus Malaysian highlands.',
   'A twin-country tour covering Singapore''s Gardens by the Bay and Universal Studios, plus Kuala Lumpur and Genting Highlands.',
   'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=1200&q=80',
   array['Gardens by the Bay','Universal Studios','Petronas Towers','Genting Highlands'], false, true, 10),

  ('nepal-everest', 'Nepal', 'South Asia', 'Nepal', 'international',
   'Kathmandu heritage and Himalayan mountain views.',
   'Nepal offers Kathmandu Durbar Square, Pokhara lakeside serenity and optional Everest scenic flights or short treks.',
   'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=1200&q=80',
   array['Pashupatinath Temple','Phewa Lake','Swayambhunath','Everest Flight'], false, true, 11),

  ('europe-classic', 'Europe Classic', 'Europe', 'France', 'international',
   'Paris, Switzerland and Amsterdam on one itinerary.',
   'A sweeping European tour through Paris, the Swiss Alps, Amsterdam and the Rhine — the classic first-time Europe experience.',
   'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=1200&q=80',
   array['Eiffel Tower','Jungfraujoch','Anne Frank House','Rhine Cruise'], true, true, 12)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Packages
-- ---------------------------------------------------------------------------
insert into public.packages
  (slug, title, subtitle, description, category, destination_id,
   price_inr, discounted_price, duration_days, duration_nights,
   min_travellers, max_travellers, departure_cities, inclusions, exclusions,
   itinerary, image_url, featured, active, sort_order, rating, review_count,
   meta_title, meta_description)
select
  p.slug, p.title, p.subtitle, p.description, p.category::package_category, d.id,
  p.price_inr, p.discounted_price, p.duration_days, p.duration_nights,
  1, 25, p.departure_cities, p.inclusions, p.exclusions,
  p.itinerary::jsonb, p.image_url, p.featured, true, p.sort_order, p.rating, p.review_count,
  p.meta_title, p.meta_description
from (values
  ('goa-beach-bliss-4d',
   'Goa Beach Bliss — 4 Days',
   'North & South Goa with beach stay',
   'A four-day escape covering Baga and Calangute beaches, South Goa''s quiet shores, Fort Aguada sunset point and a spice plantation tour. Includes airport transfers and daily breakfast.',
   'domestic', 'goa', 18999::numeric, 15999::numeric, 4, 3,
   array['Mumbai','Delhi','Bengaluru'], array['3-star beach resort','Daily breakfast','Airport transfers','Sightseeing in AC vehicle','All taxes'], array['Airfare','Lunch & dinner','Water sports','Personal expenses'],
   '[{"day":1,"title":"Arrival & North Goa","details":"Airport pickup, check-in, Baga beach evening."},{"day":2,"title":"North Goa Sightseeing","details":"Fort Aguada, Anjuna, Vagator, Calangute."},{"day":3,"title":"South Goa","details":"Colva beach, Basilica of Bom Jesus, Old Goa."},{"day":4,"title":"Departure","details":"Breakfast and drop to airport."}]'::text,
   'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=1200&q=80', true, 1, 4.7, 212,
   'Goa Beach Bliss 4 Days Tour Package | Riddhi Tour & Travels',
   'Book the Goa Beach Bliss 4-day package with beach resort stay, breakfast and sightseeing. Best price guaranteed.'),

  ('kashmir-paradise-6d',
   'Kashmir Paradise — 6 Days',
   'Srinagar, Gulmarg & Pahalgam',
   'Six days across the valley: shikara ride on Dal Lake, Gulmarg gondola, Pahalgam valley and Mughal gardens, with houseboat and hotel stay.',
   'domestic', 'kashmir-paradise', 42999::numeric, 38999::numeric, 6, 5,
   array['Delhi','Mumbai'], array['Houseboat night','Daily breakfast & dinner','All transfers','Gondola ticket (Phase 1)','Local sightseeing'], array['Airfare','Gondola Phase 2','Pony rides','Personal expenses'],
   '[{"day":1,"title":"Arrival Srinagar","details":"Shikara ride on Dal Lake."},{"day":2,"title":"Gulmarg","details":"Gondola ride, meadow walk."},{"day":3,"title":"Pahalgam","details":"Valley of shepherds, Aru Valley."},{"day":4,"title":"Srinagar","details":"Mughal gardens and Shankaracharya temple."},{"day":5,"title":"Sonmarg (optional)","details":"Thajiwas glacier."},{"day":6,"title":"Departure","details":"Transfer to airport."}]'::text,
   'https://images.unsplash.com/photo-1566837945700-30057527ade0?w=1200&q=80', true, 2, 4.9, 341,
   'Kashmir Paradise 6 Day Tour Package | Riddhi Tour & Travels',
   'Kashmir 6-day package with houseboat stay, Gulmarg gondola and Pahalgam sightseeing.'),

  ('kerala-backwaters-5d',
   'Kerala Backwaters — 5 Days',
   'Alleppey houseboat + Munnar',
   'Five days through God''s Own Country: Munnar tea hills, Alleppey houseboat cruise and Kochi''s heritage streets.',
   'domestic', 'kerala-backwaters', 31999::numeric, 28999::numeric, 5, 4,
   array['Chennai','Bengaluru','Mumbai'], array['1 night houseboat','Daily breakfast','All transfers','Sightseeing'], array['Airfare','Lunch & dinner (except houseboat)','Spice plantation entry'],
   '[{"day":1,"title":"Arrival Kochi","details":"Fort Kochi walk."},{"day":2,"title":"Munnar","details":"Tea museum, Top Station."},{"day":3,"title":"Munnar to Alleppey","details":"Board houseboat."},{"day":4,"title":"Alleppey to Kochi","details":"Backwater cruise."},{"day":5,"title":"Departure","details":"Shopping and transfer."}]'::text,
   'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=1200&q=80', true, 3, 4.8, 178,
   'Kerala Backwaters 5 Day Tour Package | Riddhi Tour & Travels',
   'Kerala 5-day package with Alleppey houseboat stay, Munnar hills and Kochi heritage walk.'),

  ('rajasthan-royal-7d',
   'Rajasthan Royal Trail — 7 Days',
   'Jaipur, Jodhpur, Jaisalmer & Udaipur',
   'The classic royal circuit: pink city forts, blue city ramparts, desert camp under the stars and Udaipur''s lake palaces.',
   'domestic', 'rajasthan-heritage', 37999::numeric, 34999::numeric, 7, 6,
   array['Delhi','Ahmedabad'], array['Heritage hotel stays','Daily breakfast','AC vehicle with driver','Desert camp with dinner'], array['Airfare','Entry tickets','Camel ride','Lunch & dinner (except desert camp)'],
   '[{"day":1,"title":"Jaipur","details":"Hawa Mahal, City Palace."},{"day":2,"title":"Jaipur","details":"Amber Fort, Jal Mahal."},{"day":3,"title":"Jodhpur","details":"Mehrangarh Fort."},{"day":4,"title":"Jaisalmer","details":"Sonar Qila, Gadisar Lake."},{"day":5,"title":"Desert Camp","details":"Sam sand dunes."},{"day":6,"title":"Udaipur","details":"Lake Pichola boat ride."},{"day":7,"title":"Departure","details":"City Palace and airport drop."}]'::text,
   'https://images.unsplash.com/photo-1477587458883-47145ed94245?w=1200&q=80', false, 4, 4.8, 264,
   'Rajasthan Royal Trail 7 Day Tour | Riddhi Tour & Travels',
   'Rajasthan 7-day heritage circuit covering Jaipur, Jodhpur, Jaisalmer and Udaipur.'),

  ('andaman-havelock-6d',
   'Andaman Havelock Escape — 6 Days',
   'Port Blair, Havelock & Neil Island',
   'Island hopping with Radhanagar Beach, Elephant Beach scuba option and coral snorkelling at Neil Island.',
   'domestic', 'andaman-islands', 54999::numeric, 49999::numeric, 6, 5,
   array['Chennai','Kolkata','Bengaluru'], array['Ferry tickets','Daily breakfast','All transfers','Snorkelling session'], array['Airfare','Scuba diving','Water sports','Personal expenses'],
   '[{"day":1,"title":"Port Blair","details":"Cellular Jail light & sound show."},{"day":2,"title":"Havelock","details":"Ferry to Radhanagar Beach."},{"day":3,"title":"Elephant Beach","details":"Snorkelling and water sports."},{"day":4,"title":"Neil Island","details":"Natural bridge and Bharatpur Beach."},{"day":5,"title":"Return Port Blair","details":"Shopping."},{"day":6,"title":"Departure","details":"Airport drop."}]'::text,
   'https://images.unsplash.com/photo-1589176654273-6d9f9e5c7e2c?w=1200&q=80', false, 5, 4.9, 143,
   'Andaman Havelock 6 Day Tour Package | Riddhi Tour & Travels',
   'Andaman 6-day island package with Havelock, Neil Island and Radhanagar Beach.'),

  ('manali-solang-5d',
   'Manali & Solang Adventure — 5 Days',
   'Rohtang, Solang Valley and Old Manali',
   'A mountain break with Rohtang Pass permit, Solang adventure sports, Hadimba temple and Old Manali café hopping.',
   'domestic', 'manali-himalayas', 24999::numeric, 22499::numeric, 5, 4,
   array['Delhi','Chandigarh'], array['Hotel with breakfast','All transfers','Rohtang permit','Sightseeing'], array['Airfare','Solang adventure activities','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Manali","details":"Check-in, Mall Road."},{"day":2,"title":"Rohtang Pass","details":"Day trip with permit."},{"day":3,"title":"Solang Valley","details":"Adventure sports."},{"day":4,"title":"Old Manali","details":"Hadimba temple, cafés."},{"day":5,"title":"Departure","details":"Transfer to airport."}]'::text,
   'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?w=1200&q=80', false, 6, 4.6, 198,
   'Manali & Solang 5 Day Tour Package | Riddhi Tour & Travels',
   'Manali 5-day package with Rohtang Pass and Solang Valley adventure.'),

  ('dubai-luxe-6d',
   'Dubai Luxe — 6 Days',
   'Burj Khalifa, desert safari & Marina cruise',
   'Six days of Dubai highlights: Burj Khalifa At The Top, desert safari with BBQ dinner, Dhow cruise and a day at Dubai Parks.',
   'international', 'dubai-luxury', 89999::numeric, 84999::numeric, 6, 5,
   array['Mumbai','Delhi','Bengaluru'], array['4-star hotel','Daily breakfast','All transfers','Desert safari with dinner','Burj Khalifa 124th floor'], array['Airfare','Visa charges','Lunch & dinner (except safari)','City tax'],
   '[{"day":1,"title":"Arrival Dubai","details":"Marina walk."},{"day":2,"title":"City Tour","details":"Burj Khalifa, Dubai Mall fountain show."},{"day":3,"title":"Desert Safari","details":"Dune bashing and BBQ dinner."},{"day":4,"title":"Dhow Cruise","details":"Creek dinner cruise."},{"day":5,"title":"Free day / Parks","details":"Optional theme park."},{"day":6,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1200&q=80', true, 7, 4.8, 302,
   'Dubai Luxe 6 Day Tour Package | Riddhi Tour & Travels',
   'Dubai 6-day package with Burj Khalifa, desert safari and Dhow cruise.'),

  ('bali-honeymoon-7d',
   'Bali Honeymoon — 7 Days',
   'Ubud, Seminyak & Nusa Penida',
   'A romantic week: Ubud jungle swings, private pool villa, Nusa Penida island tour and Seminyak sunset dinners.',
   'international', 'bali-indonesia', 94999::numeric, 89999::numeric, 7, 6,
   array['Mumbai','Delhi'], array['Private pool villa','Daily breakfast','Airport transfers','Nusa Penida tour','Couples massage'], array['Airfare','Visa on arrival','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Ubud","details":"Villa check-in."},{"day":2,"title":"Ubud","details":"Tegallalang, monkey forest."},{"day":3,"title":"Nusa Penida","details":"Day tour by fast boat."},{"day":4,"title":"Transfer Seminyak","details":"Beach day."},{"day":5,"title":"Free day","details":"Sunset dinner."},{"day":6,"title":"Couples spa","details":"Optional water sports."},{"day":7,"title":"Departure","details":"Airport drop."}]'::text,
   'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80', true, 8, 4.9, 221,
   'Bali Honeymoon 7 Day Tour Package | Riddhi Tour & Travels',
   'Bali 7-day honeymoon package with private villa, Ubud and Nusa Penida tour.'),

  ('thailand-explorer-6d',
   'Thailand Explorer — 6 Days',
   'Bangkok & Pattaya with coral island',
   'Temples, floating markets and Pattaya''s coral island — the perfect first international trip from India.',
   'international', 'thailand-bangkok', 59999::numeric, 54999::numeric, 6, 5,
   array['Mumbai','Delhi','Kolkata'], array['4-star hotel','Daily breakfast','All transfers','Coral Island tour','City tour'], array['Airfare','Visa','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Bangkok","details":"Check-in."},{"day":2,"title":"Bangkok","details":"Grand Palace, Wat Pho."},{"day":3,"title":"Floating market","details":"Damnoen Saduak."},{"day":4,"title":"Pattaya","details":"Coral Island tour."},{"day":5,"title":"Pattaya","details":"Free day, Walking Street."},{"day":6,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=1200&q=80', false, 9, 4.6, 187,
   'Thailand Explorer 6 Day Tour Package | Riddhi Tour & Travels',
   'Thailand 6-day package covering Bangkok and Pattaya with coral island tour.'),

  ('singapore-malaysia-7d',
   'Singapore & Malaysia — 7 Days',
   'Gardens by the Bay to Genting Highlands',
   'A twin-country tour with Universal Studios, Gardens by the Bay, KL city tour and Genting Highlands.',
   'international', 'singapore-malaysia', 109999::numeric, 104999::numeric, 7, 6,
   array['Mumbai','Delhi','Chennai'], array['4-star hotel','Daily breakfast','All transfers','Universal Studios ticket','Genting cable car'], array['Airfare','Visa','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Singapore","details":"Marina Bay Sands light show."},{"day":2,"title":"Universal Studios","details":"Full day."},{"day":3,"title":"Gardens by the Bay","details":"Cloud Forest, Flower Dome."},{"day":4,"title":"Johor / KL","details":"Cross to Malaysia."},{"day":5,"title":"Kuala Lumpur","details":"Petronas Towers, Batu Caves."},{"day":6,"title":"Genting Highlands","details":"Cable car, theme park."},{"day":7,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=1200&q=80', false, 10, 4.7, 156,
   'Singapore & Malaysia 7 Day Tour Package | Riddhi Tour & Travels',
   'Singapore and Malaysia 7-day package with Universal Studios and Genting Highlands.'),

  ('nepal-serenity-5d',
   'Nepal Serenity — 5 Days',
   'Kathmandu & Pokhara',
   'Heritage temples in Kathmandu, lakeside Pokhara and an optional Himalayan scenic flight.',
   'international', 'nepal-everest', 44999::numeric, 41999::numeric, 5, 4,
   array['Delhi','Kolkata'], array['3-star hotels','Daily breakfast','All transfers','Scenic flight (optional add-on)'], array['Airfare','Entry tickets','Lunch & dinner'],
   '[{"day":1,"title":"Arrival Kathmandu","details":"Durbar Square."},{"day":2,"title":"Kathmandu","details":"Pashupatinath, Boudhanath."},{"day":3,"title":"Pokhara","details":"Drive/fly to lakeside."},{"day":4,"title":"Pokhara","details":"Sarangkot sunrise, Davis Falls."},{"day":5,"title":"Departure","details":"Return to Kathmandu."}]'::text,
   'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=1200&q=80', false, 11, 4.5, 94,
   'Nepal Serenity 5 Day Tour Package | Riddhi Tour & Travels',
   'Nepal 5-day package covering Kathmandu heritage and Pokhara lakeside.'),

  ('europe-grand-10d',
   'Europe Grand Tour — 10 Days',
   'Paris, Switzerland & Amsterdam',
   'The flagship Europe itinerary: Eiffel Tower, Swiss Alps rail, Rhine cruise and Amsterdam canals.',
   'international', 'europe-classic', 249999::numeric, 234999::numeric, 10, 9,
   array['Delhi','Mumbai'], array['4-star hotels','Daily breakfast','All transfers','Swiss travel pass (3-day)','Rhine cruise'], array['Airfare','Schengen visa','Lunch & dinner','Travel insurance'],
   '[{"day":1,"title":"Arrival Paris","details":"Seine cruise."},{"day":2,"title":"Paris","details":"Eiffel Tower, Louvre."},{"day":3,"title":"Interlaken","details":"Train to Switzerland."},{"day":4,"title":"Jungfraujoch","details":"Top of Europe."},{"day":5,"title":"Lucerne","details":"Lion monument."},{"day":6,"title":"Rhine","details":"Cruise and falls."},{"day":7,"title":"Amsterdam","details":"Canal cruise."},{"day":8,"title":"Amsterdam","details":"Museums."},{"day":9,"title":"Brussels","details":"Day trip."},{"day":10,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=1200&q=80', false, 12, 4.9, 87,
   'Europe Grand 10 Day Tour Package | Riddhi Tour & Travels',
   'Europe 10-day package covering Paris, Switzerland and Amsterdam with rail passes.')
) as p(slug, title, subtitle, description, category, dest_slug, price_inr, discounted_price,
       duration_days, duration_nights, departure_cities, inclusions, exclusions, itinerary,
       image_url, featured, sort_order, rating, review_count, meta_title, meta_description)
join public.destinations d on d.slug = p.dest_slug
where not exists (select 1 from public.packages x where x.slug = p.slug);
