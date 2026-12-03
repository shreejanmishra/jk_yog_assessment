import React, { useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import type { DeliveryChannel, FindTicketLookupResponseDTO } from '@contract/index';
import { EVENT_METADATA, isValidEmail } from '@domain/index';
import { lookupTickets } from '../api/endpoints';
import { ApiClientError } from '../api/http';
import { Footer } from '../components/layout/Footer';
import { Header } from '../components/layout/Header';
import { Button } from '../ui/Button';
import { SegmentedControl, type SegmentedOption } from '../ui/SegmentedControl';
import { FieldError, TextField } from '../ui/TextField';

const DELIVERY_OPTIONS: readonly SegmentedOption<DeliveryChannel>[] = [
  {
    value: 'email',
    label: 'Resend confirmation email',
    description: 'Emails fresh Festival Pass & Invoice PDF links',
  },
  {
    value: 'sms',
    label: 'Temporary link via SMS',
    description: 'Sends a 15-minute download link to your phone',
  },
];

function scrollAndFocusField(elementId: string): void {
  const el = document.getElementById(elementId);
  if (!el) return;
  if (el instanceof HTMLElement) {
    el.focus({ preventScroll: true });
  }
  requestAnimationFrame(() => {
    const rect = el.getBoundingClientRect();
    const headerOffset = 96;
    const targetTop = Math.max(0, window.scrollY + rect.top - headerOffset);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  });
}

export function FindMyTicketPage(): React.ReactElement {
  const [email, setEmail] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [deliveryChannel, setDeliveryChannel] = useState<DeliveryChannel>('email');
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [dispatchResult, setDispatchResult] = useState<FindTicketLookupResponseDTO | null>(null);

  const trimmedEmail = email.trim();
  const trimmedLast4 = phoneLast4.trim();

  const emailError =
    submittedAttempt && !isValidEmail(trimmedEmail)
      ? 'Enter the valid email address used during checkout.'
      : null;

  const phoneLast4Error =
    submittedAttempt && !/^\d{4}$/.test(trimmedLast4)
      ? 'Enter the exact last 4 digits of the phone number used during checkout.'
      : null;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setApiError(null);

    const isEmailOk = isValidEmail(trimmedEmail);
    const isPhoneOk = /^\d{4}$/.test(trimmedLast4);

    if (!isEmailOk || !isPhoneOk) {
      flushSync(() => {
        setSubmittedAttempt(true);
      });
      scrollAndFocusField(!isEmailOk ? 'lookup-email' : 'lookup-phone-last4');
      return;
    }

    setSubmittedAttempt(true);
    setSubmitting(true);

    try {
      const result = await lookupTickets({
        email: trimmedEmail,
        phoneLast4: trimmedLast4,
        deliveryChannel,
      });
      setDispatchResult(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setApiError(err.message);
      } else {
        setApiError('Unable to look up your order right now. Please check your connection.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = (): void => {
    setDispatchResult(null);
    setApiError(null);
    setSubmittedAttempt(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-primary-dark text-white">
      <Header />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-10 sm:px-6 sm:pt-14">
        <div className="border-b border-white/10 pb-8">
          <p className="text-sm tracking-wide text-bright-gold">
            Ticket &amp; Invoice Recovery · {EVENT_METADATA.venue}
          </p>
          <h1 className="mt-2 font-serif text-4xl text-cream sm:text-5xl">Find my ticket</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/70">
            Accidentally deleted your confirmation email or closed the checkout window? Enter the
            email address and the last 4 digits of the phone number used at checkout to receive a
            fresh download link for your Festival Pass and Invoice.
          </p>
        </div>

        <div className="mt-8 space-y-6">
          {dispatchResult ? (
            <section
              aria-live="polite"
              className="rounded-container border border-gold bg-cream p-6 text-heading shadow-xl sm:p-8"
            >
              <div className="flex items-start gap-4">
                <span className="squircle flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-gold text-heading">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="space-y-2">
                  <span className="inline-block rounded-full border border-gold/50 bg-heading/[0.06] px-3 py-0.5 text-xs font-semibold text-heading">
                    {dispatchResult.matchedOrdersCount === 1
                      ? '1 confirmed order verified'
                      : `${dispatchResult.matchedOrdersCount} confirmed orders verified`}
                  </span>
                  <h2 className="font-serif text-2xl font-bold text-heading sm:text-3xl">
                    {dispatchResult.deliveryChannel === 'email'
                      ? 'Check your email inbox'
                      : 'Check your text messages'}
                  </h2>
                  <p className="text-sm leading-relaxed text-primary-text">
                    {dispatchResult.message}
                  </p>
                  <p className="text-xs font-medium text-primary-text">
                    For your security, the temporary download link expires in{' '}
                    <strong className="text-heading">
                      {dispatchResult.expiresInMinutes} minutes
                    </strong>{' '}
                    and tickets are never shown directly on this lookup screen.
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-heading/12 pt-5">
                <Button variant="dark" onClick={handleReset}>
                  Resend or try another method
                </Button>
                <Link
                  to="/"
                  className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-heading underline-offset-4 hover:underline"
                >
                  Return to festival home
                </Link>
              </div>
            </section>
          ) : (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="space-y-6 rounded-container border border-white/12 bg-white/[0.03] p-6 sm:p-8"
            >
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <TextField
                    id="lookup-email"
                    type="email"
                    autoComplete="email"
                    label="Email address"
                    placeholder="you@example.com"
                    hint="The email address entered when you booked your ticket."
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (apiError) setApiError(null);
                    }}
                    error={emailError}
                  />
                </div>

                <div className="sm:col-span-5">
                  <TextField
                    id="lookup-phone-last4"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="off"
                    label="Last 4 digits of phone"
                    placeholder="e.g. 9130"
                    hint="From the phone number used at checkout."
                    value={phoneLast4}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setPhoneLast4(digitsOnly);
                      if (apiError) setApiError(null);
                    }}
                    error={phoneLast4Error}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-white/90">
                  How should we send your download links?
                </span>
                <SegmentedControl
                  label="Delivery method"
                  options={DELIVERY_OPTIONS}
                  value={deliveryChannel}
                  onChange={setDeliveryChannel}
                />
              </div>

              {apiError && <FieldError message={apiError} />}

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                <p className="text-xs text-white/55">
                  Need a new pass instead?{' '}
                  <Link
                    to="/book"
                    className="font-medium text-bright-gold underline-offset-4 hover:underline"
                  >
                    Book festival tickets
                  </Link>
                </p>

                <Button type="submit" size="lg" loading={submitting}>
                  {deliveryChannel === 'email' ? (
                    <>
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      Resend confirmation email
                    </>
                  ) : (
                    <>
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                      Send temporary SMS link
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}

          <aside
            aria-label="Ticket lookup security notice"
            className="rounded-card border border-gold/45 bg-cream px-5 py-4 text-heading sm:px-6 sm:py-5"
          >
            <div className="flex items-start gap-3.5">
              <span className="squircle mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-gold text-heading">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-serif text-lg font-bold text-heading">
                  Security protection: two-factor verification &amp; private delivery
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-primary-text">
                  To protect your festival passes from unauthorized access, tickets and QR codes are
                  never displayed directly on screen after entering lookup details. Matching orders
                  are delivered exclusively to the verified email address or phone number on file via
                  a temporary 15-minute download link.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
