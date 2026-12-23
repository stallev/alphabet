import type { ReactNode } from "react";

export interface HomeSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

/** Секция главной: общий контейнер, якорь и заголовок второго уровня. */
export function HomeSection({ id, title, children }: HomeSectionProps) {
  const headingId = `${id}-heading`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="mx-auto max-w-[1120px] scroll-mt-20 px-4 py-12 md:px-6 md:py-16 xl:px-8"
    >
      <h2
        id={headingId}
        className="text-xl font-extrabold tracking-tight text-fg md:text-2xl"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}
