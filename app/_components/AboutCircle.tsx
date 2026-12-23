import type { Dictionary } from "@/shared/i18n/types";

import { HomeSection } from "./HomeSection";

export interface AboutCircleProps {
  t: Dictionary;
}

export function AboutCircle({ t }: AboutCircleProps) {
  const audience = [
    t.home.audienceYouth,
    t.home.audienceCamp,
    t.home.audienceSchool,
    t.home.audienceFamily,
  ];

  return (
    <HomeSection id="about" title={t.home.aboutTitle}>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-fg-muted md:text-base">
        {t.home.aboutBody}
      </p>
      <h3 className="mt-6 text-base font-bold text-fg">{t.home.audienceTitle}</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {audience.map((item) => (
          <li
            key={item}
            className="rounded-ctl-sm border border-border bg-surface px-3 py-1.5 text-sm font-semibold text-fg"
          >
            {item}
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}
