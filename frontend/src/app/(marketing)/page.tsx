import { FaqTeaser } from "@/components/Faq";
import { Features } from "@/components/Features";
import { FinalCta } from "@/components/FinalCta";
import { Hero } from "@/components/Hero";
import { HowItWorks } from "@/components/HowItWorks";
import { Marquee } from "@/components/Marquee";
import { MembershipTeaser } from "@/components/Membership";
import { SafetyTeaser } from "@/components/Safety";
import { AiSection } from "@/components/AiSection";
import { RealMoments } from "@/components/RealMoments";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Marquee />
      <Features />
      <RealMoments />
      <HowItWorks />
      <AiSection />
      <SafetyTeaser />
      <MembershipTeaser />
      <FaqTeaser />
      <FinalCta />
    </>
  );
}
