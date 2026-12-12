import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { PracticeLink } from "@/components/ReviewCta";
import heroIllustration from "@/assets/hero-tokenops.png";
import heroIllustrationWebp from "@/assets/hero-tokenops.webp";
const NO_IMAGE = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

export function HomeHero({ primaryAction }: { primaryAction: ReactNode }) {
  return (
    <section className="hero-band">
      <div>
        <p className="eyebrow">FinOps for tokens</p>
        <h1>Run LLM spend like a professional operating discipline.</h1>
        <p className="hero-copy">
          TokenOps applies visibility, allocation, optimization, and governance to LLM token
          consumption so AI products can scale without invoice surprises.
        </p>
        <div className="hero-actions">
          {primaryAction}
          <PracticeLink />
          <Link className="secondary-action" to="/studio" search={{ section: undefined }}>
            Open Ops Studio
          </Link>
          <Link className="secondary-action" to="/dashboard">
            View dashboard
          </Link>
        </div>
      </div>
      <div className="hero-illustration">
        <picture>
          <source media="(max-width: 639px)" srcSet={NO_IMAGE} />
          <source type="image/webp" srcSet={heroIllustrationWebp} />
          <img
            src={heroIllustration}
            alt="TokenOps illustration: glowing gold token coin with a rising cost chart"
            width={1024}
            height={1024}
            decoding="async"
            fetchPriority="high"
          />
        </picture>
      </div>
    </section>
  );
}
