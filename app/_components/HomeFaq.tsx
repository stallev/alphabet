import { ChevronDown } from "lucide-react";

import type { Dictionary } from "@/shared/i18n/types";
import { serializeJsonLd } from "@/shared/seo/json-ld";

import { HomeSection } from "./HomeSection";

export interface HomeFaqProps {
  t: Dictionary;
}

export function HomeFaq({ t }: HomeFaqProps) {
  const items = [
    { question: t.home.faqInstallQuestion, answer: t.home.faqInstallAnswer },
    { question: t.home.faqTeamsQuestion, answer: t.home.faqTeamsAnswer },
    { question: t.home.faqScreenQuestion, answer: t.home.faqScreenAnswer },
    { question: t.home.faqLanguagesQuestion, answer: t.home.faqLanguagesAnswer },
    { question: t.home.faqAccountQuestion, answer: t.home.faqAccountAnswer },
  ];

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <HomeSection id="faq" title={t.home.faqTitle}>
      <div className="mt-6 grid max-w-3xl gap-3">
        {items.map((item) => (
          <details
            key={item.question}
            className="group rounded-card border border-border bg-surface px-4 py-3 shadow-card"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-ctl text-sm font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
              {item.question}
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-fg-muted transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-fg-muted">{item.answer}</p>
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
      />
    </HomeSection>
  );
}
