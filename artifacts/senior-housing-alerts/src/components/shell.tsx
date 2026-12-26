import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { BrandMark } from './house';

const NAV = [
  { href: '/', label: 'Alerts', id: 'alerts' },
  { href: '/sources', label: 'Sources', id: 'sources' },
  { href: '/prepare', label: 'Get ready', id: 'prepare' },
];

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <a
        href="#main"
        className="btn btn-lamp sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50"
        data-testid="link-skip"
      >
        Skip to the page
      </a>
      <header className="no-print border-b-2 border-primary bg-card">
        <div className="shell flex flex-col gap-x-8 md:flex-row md:items-stretch md:justify-between">
          <Link
            href="/"
            className="flex items-center gap-3 py-3 font-serif text-xl leading-tight"
            data-testid="link-home"
          >
            <BrandMark />
            <span>Senior Housing Early Alerts</span>
          </Link>
          <nav aria-label="Main" className="-mx-2 flex md:mx-0 md:gap-2">
            {NAV.map((item) => {
              const active = location === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  data-testid={`link-nav-${item.id}`}
                  className={`flex min-h-12 flex-1 items-center justify-center whitespace-nowrap border-b-[6px] px-3 pt-1.5 text-lg font-semibold hover:bg-accent md:flex-none md:px-4 ${
                    active ? 'border-[hsl(var(--lamp))]' : 'border-transparent'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      <footer className="no-print bg-primary text-primary-foreground">
        <div className="shell grid gap-6 py-10 md:grid-cols-[3fr_2fr] md:gap-16">
          <p>
            This page gathers public information. It gives no private or
            priority access to any home. Always confirm dates, age rules and
            income limits with the property before you count on them.
          </p>
          <p>
            What you follow and tick off is saved only in this browser, on this
            device. A relative using another phone or computer will have their
            own list.
          </p>
        </div>
      </footer>
    </div>
  );
}
