import Link from 'next/link';

import { SITE } from '@/shared/config/site';
import type { ActiveLocale } from '@/shared/domain/locale';
import { getDictionary, getDictionaryByLocale } from '@/shared/i18n/server';

export async function SiteFooter({ locale }: { locale?: ActiveLocale } = {}) {
  const t = locale ? getDictionaryByLocale(locale) : await getDictionary();
  const year = new Date().getFullYear();
  const home = locale ? `/${locale}` : '/';

  const sections = [
    { href: `${home}#games`, label: t.catalog.title },
    { href: `${home}#how-to-play`, label: t.home.howTitle },
    { href: `${home}#about`, label: t.home.aboutTitle },
    { href: `${home}#faq`, label: t.home.faqTitle },
  ];

  return (
    <footer className="border-t border-border bg-surface px-4 py-8 text-sm text-fg-muted md:px-6 xl:px-8">
      <div className="mx-auto flex max-w-[1120px] flex-col items-center gap-4 text-center md:flex-row md:justify-between md:text-left">
        <nav aria-label={t.nav.sections}>
          <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {sections.map((section) => (
              <li key={section.href}>
                <Link
                  href={section.href}
                  className="rounded-ctl font-semibold text-fg transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {section.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p>
          © {year} {SITE.name}
        </p>
      </div>
    </footer>
  );
}
