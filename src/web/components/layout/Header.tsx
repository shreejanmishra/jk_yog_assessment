import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Ticket } from 'lucide-react';

export type LandingSectionId = 'home' | 'about' | 'mission' | 'contribute';

const NAV_ITEMS: readonly { id: LandingSectionId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About us' },
  { id: 'mission', label: 'Our mission' },
  { id: 'contribute', label: 'Contribute to the cause' },
];

export interface HeaderProps {
  activeSection?: LandingSectionId;
  onSelectSection?: (id: LandingSectionId) => void;
}

export function Header({
  activeSection = 'home',
  onSelectSection,
}: HeaderProps): React.ReactElement {
  const location = useLocation();
  const navigate = useNavigate();

  const isLanding = location.pathname === '/';
  const isFindTicket = location.pathname === '/find-ticket';

  const goToSection = (sectionId: LandingSectionId): void => {
    if (isLanding) {
      onSelectSection?.(sectionId);
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate(`/#${sectionId}`);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-primary-dark/95 backdrop-blur-md">
      <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left cluster: Brand wordmark + divider + inline navigation links pinned to left edge */}
        <div className="flex min-w-0 items-center gap-5">
          <Link
            to="/"
            onClick={() => isLanding && goToSection('home')}
            className="shrink-0 font-serif text-lg font-semibold tracking-tight text-white transition-colors hover:text-cream"
          >
            Sharad Utsav <span className="text-primary">2026</span>
          </Link>

          <span aria-hidden="true" className="hidden h-4 w-px bg-white/15 lg:block" />

          <nav aria-label="Page sections" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const isActive = isLanding && activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToSection(item.id)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`relative cursor-pointer rounded-control px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-white/65 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {item.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-primary"
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right cluster: Public Find My Ticket lookup + Book tickets CTA */}
        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            to="/find-ticket"
            aria-current={isFindTicket ? 'page' : undefined}
            className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors ${
              isFindTicket
                ? 'border-bright-gold bg-white/[0.08] text-cream'
                : 'border-white/20 bg-white/[0.04] text-white/85 hover:border-gold/70 hover:text-white'
            }`}
          >
            <Ticket className="h-4 w-4 text-bright-gold" aria-hidden="true" />
            <span>Find my ticket</span>
          </Link>

          {location.pathname !== '/book' && (
            <button
              type="button"
              onClick={() => navigate('/book')}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-dark transition-colors hover:bg-bright-gold"
            >
              Book tickets
            </button>
          )}
        </div>
      </div>

      {isLanding && (
        <nav
          aria-label="Page sections"
          className="flex gap-5 overflow-x-auto border-t border-white/10 px-4 lg:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToSection(item.id)}
                aria-current={isActive ? 'true' : undefined}
                className={`shrink-0 cursor-pointer border-b-2 py-2.5 text-sm transition-colors ${
                  isActive ? 'border-primary text-white' : 'border-transparent text-white/60'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
