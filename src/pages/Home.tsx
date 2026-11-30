import { Seo } from '@/components/Seo';
import { HomeFaresSection } from '@/components/home/HomeFaresSection';
import {
  PremiumHero, ServicesSection, HowItWorks, GalleryPreview, FaqSection, PremiumContactCTA,
} from '@/components/home/PremiumSections';
import { FleetPreviewSection } from '@/components/fleet/FleetPreviewSection';
import { ReviewsSection } from '@/components/home/ReviewsSection';
import { useSiteContent } from '@/hooks/useSiteContent';

const DEFAULT_SEO = {
  title: 'Car Rental, Taxi Services & Tour Packages in Ahmedabad',
  description: 'Riddhi Tour & Travels in New Ranip, Ahmedabad — one-way taxis, round trips, airport transfers, local rentals, tour packages and corporate transport. Enquire online.',
};

export default function Home() {
  const { data: seo } = useSiteContent<typeof DEFAULT_SEO>('seo-home', DEFAULT_SEO);
  return (
    <>
      <Seo title={seo.title} description={seo.description} path="/" />
      <PremiumHero />
      <FleetPreviewSection />
      <HomeFaresSection />
      <ServicesSection />
      <HowItWorks />
      <ReviewsSection />
      <GalleryPreview />
      <FaqSection />
      <div className="container-site pb-16 lg:pb-24">
        <PremiumContactCTA />
      </div>
    </>
  );
}
