import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Clock, Download, FileDown, FileText } from 'lucide-react';
import type { TicketAccessResponseDTO } from '@contract/index';
import { cents, EVENT_METADATA, formatUSD } from '@domain/index';
import {
  fetchRecoveredTickets,
  getRecoveredInvoicePdfUrl,
  getRecoveredPassesPdfUrl,
} from '../api/endpoints';
import { ApiClientError } from '../api/http';
import { Footer } from '../components/layout/Footer';
import { Header } from '../components/layout/Header';
import { BoardingPassTicket } from '../features/booking/components/BoardingPassTicket';
import { Button } from '../ui/Button';

type AccessLoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: TicketAccessResponseDTO }
  | { status: 'expired'; message: string }
  | { status: 'invalid'; message: string };

export function TicketAccessPage(): React.ReactElement {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<AccessLoadState>({ status: 'loading' });

  useEffect(() => {
    if (!token) {
      setState({
        status: 'invalid',
        message: 'Missing ticket recovery token. Please request a fresh link on Find My Ticket.',
      });
      return;
    }

    let active = true;
    setState({ status: 'loading' });

    fetchRecoveredTickets(token)
      .then((data) => {
        if (active) {
          setState({ status: 'ready', data });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.statusCode === 410) {
          setState({ status: 'expired', message: err.message });
          return;
        }
        if (err instanceof ApiClientError) {
          setState({ status: 'invalid', message: err.message });
          return;
        }
        setState({
          status: 'invalid',
          message: 'Unable to load your tickets right now. Please check your connection.',
        });
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="flex min-h-screen flex-col bg-primary-dark text-white">
      <Header />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-10 sm:px-6 sm:pt-14">
        <div className="border-b border-white/10 pb-8">
          <p className="text-sm tracking-wide text-bright-gold">
            Verified Ticket &amp; Invoice Download · {EVENT_METADATA.venue}
          </p>
          <h1 className="mt-2 font-serif text-4xl text-cream sm:text-5xl">
            Your festival passes &amp; invoice
          </h1>
        </div>

        <div className="mt-8">
          {state.status === 'loading' && (
            <p className="py-12 text-center text-sm text-white/65">
              Verifying your temporary download link…
            </p>
          )}

          {(state.status === 'expired' || state.status === 'invalid') && (
            <section className="rounded-container border border-gold bg-cream p-6 text-heading shadow-xl sm:p-8">
              <div className="flex items-start gap-4">
                <span className="squircle flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-heading text-cream">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-2">
                  <h2 className="font-serif text-2xl font-bold text-heading">
                    {state.status === 'expired'
                      ? 'Temporary download link expired'
                      : 'Invalid download link'}
                  </h2>
                  <p className="text-sm leading-relaxed text-primary-text">{state.message}</p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-heading/12 pt-5">
                <Link to="/find-ticket">
                  <Button variant="dark">Request a fresh link on Find My Ticket</Button>
                </Link>
                <Link
                  to="/"
                  className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-heading underline-offset-4 hover:underline"
                >
                  Back to festival home
                </Link>
              </div>
            </section>
          )}

          {state.status === 'ready' && token && (
            <div className="space-y-10">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-bright-gold/45 bg-white/[0.04] px-4 py-3 text-xs text-white/80">
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-4 w-4 text-bright-gold" aria-hidden="true" />
                  <span>
                    Temporary access active until{' '}
                    <strong className="text-cream">
                      {new Date(state.data.expiresAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </strong>
                    . Save your PDF files to your device now.
                  </span>
                </span>
                <span className="font-semibold text-bright-gold">
                  {state.data.bookings.length === 1
                    ? '1 confirmed booking'
                    : `${state.data.bookings.length} confirmed bookings`}
                </span>
              </div>

              {state.data.bookings.map((booking) => (
                <section
                  key={booking.bookingId}
                  aria-label={`Booking ${booking.reference}`}
                  className="space-y-6 rounded-container border border-white/12 bg-white/[0.03] p-6 sm:p-8"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-white/10 pb-4">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-bright-gold">
                        Booking reference {booking.reference}
                      </span>
                      <h2 className="mt-1 font-serif text-2xl text-cream">
                        {booking.booker.fullName} · {booking.passes.length}{' '}
                        {booking.passes.length === 1 ? 'pass' : 'passes'}
                      </h2>
                    </div>
                    <div className="text-left sm:text-right">
                      <span className="block text-xs text-white/55">Total paid</span>
                      <span className="tabular font-serif text-2xl text-bright-gold">
                        {formatUSD(cents(booking.totalCents))}
                      </span>
                    </div>
                  </div>

                  {/* Downloadable file icon cards */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <a
                      href={getRecoveredPassesPdfUrl(token, booking.bookingId)}
                      download
                      className="group flex items-center justify-between gap-3 rounded-card border border-gold bg-cream px-4 py-3.5 text-heading transition-colors hover:border-bright-gold"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-gold text-heading">
                          <FileDown className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-heading">
                            {booking.passes.length > 1
                              ? 'Festival Passes (PDF)'
                              : 'Festival Pass (PDF)'}
                          </p>
                          <p className="truncate text-xs text-primary-text">
                            Sharad-Utsav-Passes-{booking.reference}.pdf
                          </p>
                        </div>
                      </div>
                      <Download
                        className="h-4 w-4 shrink-0 text-heading transition-transform group-hover:translate-y-0.5"
                        aria-hidden="true"
                      />
                    </a>

                    {booking.invoice && (
                      <a
                        href={getRecoveredInvoicePdfUrl(token, booking.bookingId)}
                        download
                        className="group flex items-center justify-between gap-3 rounded-card border border-gold bg-cream px-4 py-3.5 text-heading transition-colors hover:border-bright-gold"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-heading text-cream">
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-heading">Invoice (PDF)</p>
                            <p className="truncate text-xs text-primary-text">
                              Invoice-{booking.invoice.invoiceNumber}.pdf
                            </p>
                          </div>
                        </div>
                        <Download
                          className="h-4 w-4 shrink-0 text-heading transition-transform group-hover:translate-y-0.5"
                          aria-hidden="true"
                        />
                      </a>
                    )}
                  </div>

                  <div className="space-y-5">
                    {booking.passes.map((pass) => (
                      <BoardingPassTicket
                        key={pass.attendeeId}
                        bookingId={booking.bookingId}
                        reference={booking.reference}
                        pass={pass}
                        showSingleDownloadButton={booking.passes.length > 1}
                        singlePassDownloadUrl={getRecoveredPassesPdfUrl(
                          token,
                          booking.bookingId,
                          pass.attendeeId,
                        )}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
