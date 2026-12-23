import type { Dictionary } from "@/shared/i18n/types";

import { HomeSection } from "./HomeSection";

export interface HowToPlayProps {
  t: Dictionary;
}

export function HowToPlay({ t }: HowToPlayProps) {
  const steps = [
    { title: t.home.stepChooseTitle, body: t.home.stepChooseBody },
    { title: t.home.stepGatherTitle, body: t.home.stepGatherBody },
    { title: t.home.stepPlayTitle, body: t.home.stepPlayBody },
  ];

  return (
    <HomeSection id="how-to-play" title={t.home.howTitle}>
      <p className="mt-3 max-w-2xl text-sm text-fg-muted">{t.home.howLead}</p>
      <ol className="mt-6 grid gap-4 md:grid-cols-3 md:gap-6">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="rounded-card border border-border bg-surface p-4 shadow-card"
          >
            <span
              aria-hidden
              className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold tabular-nums text-primary-fg"
            >
              {index + 1}
            </span>
            <h3 className="mt-3 text-base font-bold text-fg">{step.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-fg-muted">{step.body}</p>
          </li>
        ))}
      </ol>
    </HomeSection>
  );
}
