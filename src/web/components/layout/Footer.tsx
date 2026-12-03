import React from 'react';
import { Link } from 'react-router-dom';
import { EVENT_METADATA } from '@domain/index';

export function Footer(): React.ReactElement {
  return (
    <footer className="mt-24 border-t border-white/10">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 text-sm sm:grid-cols-3 sm:px-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="squircle flex h-7 w-7 items-center justify-center rounded-[9px] border border-gold/50 bg-primary/15 text-sm leading-none text-bright-gold"
            >
              🕉
            </span>
            <p className="font-serif text-lg text-white">
              Sharad Utsav <span className="text-primary">2026</span>
            </p>
          </div>
          <p className="mt-2.5 leading-relaxed text-white/60">
            {EVENT_METADATA.venue}
            <br />
            {EVENT_METADATA.address}
          </p>
        </div>
        <div>
          <p className="font-medium text-white">Festival</p>
          <p className="mt-2 leading-relaxed text-white/60">
            Thursday 10 – Monday 14 December 2026
            <br />
            Gates open at 5:00 pm each evening
          </p>
        </div>
        <div>
          <p className="font-medium text-white">Tickets &amp; support</p>
          <p className="mt-2 leading-relaxed text-white/60">
            Closed your browser or deleted your confirmation email?{' '}
            <Link
              to="/find-ticket"
              className="font-medium text-bright-gold underline-offset-4 hover:underline"
            >
              Find my ticket
            </Link>{' '}
            to resend your pass and invoice.
          </p>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-white/45 sm:px-6">
          © 2026 Radha Krishna Temple, Allen, Texas. All prices in US dollars.
        </p>
      </div>
    </footer>
  );
}
