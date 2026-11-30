import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, MapPin, CalendarDays, ShieldCheck, Sparkles } from 'lucide-react';
import { TRAVEL_IMAGE_FALLBACK } from '@/lib/imageFallbacks';

const SLIDES = [
  {
    url: TRAVEL_IMAGE_FALLBACK,
    tag: 'Rajasthan · India',
    title: 'Where every journey becomes a story',
  },
  {
    url: TRAVEL_IMAGE_FALLBACK,
    tag: 'Dubai · UAE',
    title: 'Luxury escapes, effortless planning',
  },
  {
    url: TRAVEL_IMAGE_FALLBACK,
    tag: 'Bali · Indonesia',
    title: 'Handcrafted holidays for every traveller',
  },
];

export function Hero() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [slide, setSlide] = useState(0);

  // Rotating background
  useEffect(() => {
    const id = window.setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 6000);
    return () => window.clearInterval(id);
  }, []);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/packages?search=${encodeURIComponent(q)}` : '/packages');
  };

  const current = SLIDES[slide] ?? SLIDES[0]!;

  return (
    <section className="relative isolate flex min-h-[85vh] items-center overflow-hidden bg-navy-950 lg:min-h-[92vh]">
      {/* Background slides */}
      {SLIDES.map((s, i) => (
        <div
          key={`${s.tag}-${i}`}
          aria-hidden
          className={`absolute inset-0 transition-opacity duration-[1800ms] ${i === slide ? 'opacity-100' : 'opacity-0'}`}
        >
          <img
            src={s.url}
            alt=""
            loading={i === 0 ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={i === 0 ? 'high' : 'auto'}
            className="h-full w-full object-cover"
          />
        </div>
      ))}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-navy-950/92 via-navy-950/70 to-navy-950/35" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-navy-950 to-transparent" />

      <div className="container-site relative z-10 py-24 lg:py-28">
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="max-w-3xl"
        >
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-gold-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">
            <Sparkles size={13} aria-hidden /> {current.tag}
          </span>

          <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
            {current.title}
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-navy-200 sm:text-lg">
            Premium domestic &amp; international tour packages with transparent pricing,
            verified stays and secure online booking.
          </p>

          {/* Destination search */}
          <form onSubmit={onSubmit} className="mt-9 max-w-2xl" role="search" aria-label="Destination search">
            <div className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white/95 p-2 shadow-2xl backdrop-blur sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center gap-3 px-3 py-2">
                <Search size={18} className="shrink-0 text-navy-500" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search a destination or package — Goa, Kashmir, Bali…"
                  aria-label="Search destinations"
                  className="w-full bg-transparent text-sm text-navy-950 placeholder:text-navy-500 focus:outline-none"
                />
              </div>
              <button type="submit" className="btn-gold !py-3 sm:px-7">
                Search
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-navy-300">
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={13} className="text-gold-400" aria-hidden /> Popular:
              </span>
              {['Goa', 'Kashmir', 'Kerala', 'Dubai', 'Bali'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => navigate(`/packages?search=${encodeURIComponent(d)}`)}
                  className="rounded-full border border-white/20 px-3 py-1 transition-colors hover:border-gold-400 hover:text-gold-300"
                >
                  {d}
                </button>
              ))}
            </div>
          </form>

          <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3 text-sm text-navy-200">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={16} className="text-emerald-400" aria-hidden /> 100% secure payments
            </span>
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={16} className="text-gold-400" aria-hidden /> Free date changes*
            </span>
            <span className="inline-flex items-center gap-2">
              <Sparkles size={16} className="text-gold-400" aria-hidden /> 4.8★ traveller rating
            </span>
          </div>
        </motion.div>
      </div>

      {/* Slide indicators */}
      <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2" aria-hidden>
        {SLIDES.map((s, i) => (
          <button
            key={`${s.tag}-${i}`}
            type="button"
            onClick={() => setSlide(i)}
            aria-label={`Show slide ${i + 1}`}
            className={`h-1.5 rounded-full transition-all ${i === slide ? 'w-8 bg-gold-400' : 'w-3 bg-white/40'}`}
          />
        ))}
      </div>
    </section>
  );
}
