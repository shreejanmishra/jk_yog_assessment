import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import {
  BookingIntentSchema,
  CreateBookingRequestSchema,
  FindTicketLookupRequestSchema,
  SimulatePaymentRequestSchema,
  type BookingDetailResponseDTO,
  type EventCatalogResponseDTO,
  type FindTicketLookupResponseDTO,
  type QuoteResponseDTO,
  type TicketAccessResponseDTO,
} from '@contract/index';
import {
  calculateBookingQuote,
  collectPromoParticipants,
  EVENT_METADATA,
  FESTIVAL_DAYS,
  formatUSD,
  getStockStatus,
  type BookingIntent,
} from '@domain/index';
import {
  AppError,
  BadRequestError,
  ConflictError,
  GoneError,
  NotFoundError,
  RuleViolationError,
  UnauthorizedError,
} from './http/app-errors';
import { parseBody } from './http/parse-body';
import { createClock, type Clock } from './lib/clock';
import {
  generateRecoveryToken,
  hashRequestPayload,
  sha256Hex,
} from './lib/reference';
import { generateBoardingPassesPdf } from './pdf/boarding-pass.pdf';
import { generateInvoicePdf } from './pdf/invoice.pdf';
import { getDefaultStore } from './store';
import type { BookingDataStore } from './store/types';

const RECOVERY_TTL_MINUTES = 15;

export interface AppDependencies {
  readonly store?: BookingDataStore;
  readonly clock?: Clock;
}

interface RequestWithContext extends Request {
  requestId?: string;
}

function toDomainBookingIntent(dto: ReturnType<typeof BookingIntentSchema.parse>): BookingIntent {
  return {
    mode: dto.mode,
    booker: dto.booker,
    attendees: dto.attendees,
    familyGroups: dto.familyGroups,
    promoCode: dto.promoCode,
  };
}

function extractIntentPromoParticipants(intent: BookingIntent) {
  return collectPromoParticipants({
    booker: intent.booker,
    attendees: intent.attendees.map((a) => ({
      category: a.selectedCategory,
      fullName: a.fullName,
      email: a.email ?? null,
      phone: a.phone ?? null,
      guardianPhone: a.guardian?.phone ?? null,
    })),
  });
}

export function createApp(deps: AppDependencies = {}): express.Express {
  const store = deps.store ?? getDefaultStore();
  const clock = deps.clock ?? createClock();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Request correlation ID
  app.use((req: RequestWithContext, res: Response, next: NextFunction) => {
    const id = `req_${crypto.randomBytes(6).toString('hex')}`;
    req.requestId = id;
    res.setHeader('X-Request-Id', id);
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(express.json({ limit: '128kb' }));

  const api = express.Router();

  // Health check
  api.get('/health', (_req, res) => {
    res.json({ ok: true, timestamp: clock.nowIso() });
  });

  // Live Event Catalog & Remaining Stock
  api.get('/event', async (_req, res) => {
    await store.releaseExpiredHolds(clock.now());
    const { products } = await store.getCatalogAndPromos();

    const response: EventCatalogResponseDTO = {
      event: {
        slug: EVENT_METADATA.slug,
        name: EVENT_METADATA.name,
        venue: EVENT_METADATA.venue,
        address: EVENT_METADATA.address,
        timezone: EVENT_METADATA.timezone,
        currency: 'USD',
        startsOn: EVENT_METADATA.startsOn,
        endsOn: EVENT_METADATA.endsOn,
        ageReferenceDate: EVENT_METADATA.ageReferenceDate,
        holdMinutes: EVENT_METADATA.holdMinutes,
        maxAttendeesPerBooking: EVENT_METADATA.maxAttendeesPerBooking,
        maxDandiyaPairsPerAttendee: EVENT_METADATA.maxDandiyaPairsPerAttendee,
        todayIsoDate: clock.todayFestivalIsoDate(),
      },
      days: FESTIVAL_DAYS.map((d) => ({
        date: d.date,
        shortLabel: d.shortLabel,
        fullLabel: d.fullLabel,
        highlight: d.highlight,
      })),
      products: products.map((p) => ({
        code: p.code,
        name: p.name,
        description: p.description,
        category: p.category,
        ageBand: p.ageBand,
        pricingUnit: p.pricingUnit,
        dayRule: p.dayRule,
        allowedDates: p.allowedDates ? [...p.allowedDates] : null,
        unitPriceCents: p.unitPriceCents,
        availability: {
          total: p.totalStock,
          remaining: p.remainingStock,
          status: getStockStatus(p.remainingStock),
        },
      })),
    };

    res.json(response);
  });

  // Stateless Server Price & Rule Quote
  const quoteLimiter = rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  api.post('/quote', quoteLimiter, async (req, res) => {
    const parsed = parseBody(BookingIntentSchema, req.body);
    const now = clock.now();
    await store.releaseExpiredHolds(now);
    const { products, promos } = await store.getCatalogAndPromos();

    const domainIntent = toDomainBookingIntent(parsed);
    const priorPromoRedemption = parsed.promoCode?.trim()
      ? await store.findPriorPromoRedemption(extractIntentPromoParticipants(domainIntent), now)
      : null;

    const result = calculateBookingQuote({
      intent: domainIntent,
      products,
      promos,
      nowIso: now.toISOString(),
      todayIsoDate: clock.todayFestivalIsoDate(),
      strictPromo: false,
      priorPromoRedemption,
    });

    if (!result.ok) {
      throw new RuleViolationError(
        'Please fix the highlighted booking rules before continuing.',
        result.violations,
      );
    }

    const dto: QuoteResponseDTO = {
      currency: 'USD',
      lines: result.quote.lines.map((l) => ({
        productCode: l.productCode,
        label: l.label,
        attendeeClientId: l.attendeeClientId,
        familyGroupId: l.familyGroupId,
        eventDate: l.eventDate,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        lineTotalCents: l.lineTotalCents,
      })),
      attendeePasses: result.quote.attendeePasses.map((p) => ({
        clientId: p.clientId,
        fullName: p.fullName,
        age: p.age,
        ageBand: p.ageBand,
        requiresGuardian: p.requiresGuardian,
        guardian: p.guardian,
        passKind: p.passKind,
        passLabel: p.passLabel,
        validDates: [...p.validDates],
        validDatesDisplay: p.validDatesDisplay,
        extrasSummary: [...p.extrasSummary],
      })),
      subtotalCents: result.quote.subtotalCents,
      discountCents: result.quote.discountCents,
      totalCents: result.quote.totalCents,
      promo: {
        status: result.quote.promo.status,
        code: result.quote.promo.code,
        discountCents: result.quote.promo.discountCents,
        message: result.quote.promo.message,
        rejectionCode: result.quote.promo.rejectionCode,
      },
      warnings: [...result.quote.warnings],
    };

    res.json(dto);
  });

  // Create Booking + Atomic 10-Minute Stock Hold
  api.post('/bookings', async (req: RequestWithContext, res) => {
    const rawIdemKey = req.header('Idempotency-Key')?.trim();
    if (!rawIdemKey || rawIdemKey.length < 8 || rawIdemKey.length > 128) {
      throw new BadRequestError('A valid Idempotency-Key header (8–128 chars) is required.');
    }

    const parsed = parseBody(CreateBookingRequestSchema, req.body);
    const now = clock.now();
    await store.releaseExpiredHolds(now);
    const { products, promos } = await store.getCatalogAndPromos();

    const domainIntent = toDomainBookingIntent(parsed);
    const priorPromoRedemption = parsed.promoCode?.trim()
      ? await store.findPriorPromoRedemption(extractIntentPromoParticipants(domainIntent), now)
      : null;

    const quoteResult = calculateBookingQuote({
      intent: domainIntent,
      products,
      promos,
      nowIso: now.toISOString(),
      todayIsoDate: clock.todayFestivalIsoDate(),
      strictPromo: true,
      priorPromoRedemption,
    });

    if (!quoteResult.ok) {
      throw new RuleViolationError(
        'Booking validation failed on server.',
        quoteResult.violations,
      );
    }

    if (quoteResult.quote.totalCents !== parsed.expectedTotalCents) {
      throw new ConflictError(
        'PRICE_CHANGED',
        `Server calculated ${formatUSD(quoteResult.quote.totalCents)}, which differs from client expected total. Please review the updated amount.`,
      );
    }

    const created = await store.createBookingHold({
      idempotencyKey: rawIdemKey,
      requestHash: hashRequestPayload({
        mode: parsed.mode,
        booker: parsed.booker,
        attendees: parsed.attendees,
        familyGroups: parsed.familyGroups,
        promoCode: parsed.promoCode ?? '',
        paymentMethod: parsed.paymentMethod,
      }),
      mode: parsed.mode,
      booker: parsed.booker,
      paymentMethod: parsed.paymentMethod,
      quote: quoteResult.quote,
      now,
    });

    res.status(201).json(created);
  });

  // Get Booking Details (passes, invoice, email status)
  api.get('/bookings/:id', async (req, res) => {
    const detail = await store.getBookingDetail(req.params.id, clock.now());
    if (!detail) {
      throw new NotFoundError('Booking not found.');
    }
    res.json(detail);
  });

  // Simulated Payment Gateway Callback
  api.post('/bookings/:id/simulate-pay', async (req, res) => {
    const parsed = parseBody(SimulatePaymentRequestSchema, req.body);
    const bookingId = req.params.id;
    if (!bookingId) {
      throw new BadRequestError('Missing booking ID.');
    }

    const result = await store.processSimulatedPayment({
      bookingId,
      outcome: parsed.outcome,
      method: parsed.method,
      cardLast4: parsed.cardLast4,
      now: clock.now(),
    });

    const redirectUrl =
      result.status === 'confirmed'
        ? `/book?bookingId=${result.bookingId}&payment=success`
        : `/book?bookingId=${result.bookingId}&payment=cancelled`;

    res.json({
      bookingId: result.bookingId,
      reference: result.reference,
      status: result.status,
      redirectUrl,
      message:
        result.status === 'confirmed'
          ? 'Payment confirmed! Your festival passes and invoice are ready.'
          : 'Booking cancelled and held tickets returned to availability.',
    });
  });

  // Vector Festival Pass PDF
  api.get('/bookings/:id/passes.pdf', async (req, res) => {
    const detail = await store.getBookingDetail(req.params.id, clock.now());
    if (!detail) {
      throw new NotFoundError('Booking not found.');
    }
    if (detail.status !== 'confirmed') {
      throw new ConflictError(
        'NOT_CONFIRMED',
        'Festival passes are only issued once payment is confirmed.',
      );
    }

    const attendeeIdFilter =
      typeof req.query.attendeeId === 'string' ? req.query.attendeeId : undefined;
    const targetPasses = attendeeIdFilter
      ? detail.passes.filter((p) => p.attendeeId === attendeeIdFilter)
      : detail.passes;

    if (targetPasses.length === 0) {
      throw new NotFoundError('Requested passholder not found in this booking.');
    }

    const pdfBuffer = await generateBoardingPassesPdf(detail, targetPasses);
    const filename =
      targetPasses.length === 1
        ? `Sharad-Utsav-Pass-${targetPasses[0]!.passCode}.pdf`
        : `Sharad-Utsav-Passes-${detail.reference}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuffer);
  });

  // Itemized Invoice PDF
  api.get('/bookings/:id/invoice.pdf', async (req, res) => {
    const detail = await store.getBookingDetail(req.params.id, clock.now());
    if (!detail) {
      throw new NotFoundError('Booking not found.');
    }
    if (detail.status !== 'confirmed' || !detail.invoice) {
      throw new ConflictError(
        'NOT_CONFIRMED',
        'Invoice is generated once payment is confirmed.',
      );
    }

    const pdfBuffer = await generateInvoicePdf(detail);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Invoice-${detail.invoice.invoiceNumber}.pdf"`,
    );
    res.send(pdfBuffer);
  });

  // Simulated Sent Confirmation Email Viewer
  api.get('/bookings/:id/email', async (req, res) => {
    const email = await store.getSimulatedEmail(req.params.id);
    if (!email) {
      throw new NotFoundError('Confirmation email has not been generated for this booking yet.');
    }
    res.json(email);
  });

  // Public "Find My Ticket" Two-Factor Lookup (Email + Last 4 Phone Digits)
  // Security Rule: NEVER return booking IDs, passes, QR codes, or recovery tokens in this HTTP response.
  const ticketLookupLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 15,
    standardHeaders: true,
    legacyHeaders: false,
  });

  api.post('/tickets/lookup', ticketLookupLimiter, async (req, res) => {
    const parsed = parseBody(FindTicketLookupRequestSchema, req.body);
    const now = clock.now();
    const rawToken = generateRecoveryToken();
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(now.getTime() + RECOVERY_TTL_MINUTES * 60 * 1000);

    const recovery = await store.requestTicketRecovery({
      email: parsed.email,
      phoneLast4: parsed.phoneLast4,
      deliveryChannel: parsed.deliveryChannel,
      rawToken,
      tokenHash,
      expiresInMinutes: RECOVERY_TTL_MINUTES,
      expiresAt,
      now,
    });

    if (!recovery) {
      throw new NotFoundError(
        'No confirmed ticket order matched that email address and phone last 4 digits. Please check the details entered during checkout.',
        'BOOKING_NOT_FOUND',
      );
    }

    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[ticket-recovery] Dispatched ${parsed.deliveryChannel.toUpperCase()} recovery link to ${recovery.maskedDestination} -> /ticket-access/${rawToken}`,
      );
    }

    const response: FindTicketLookupResponseDTO = {
      dispatched: true,
      deliveryChannel: parsed.deliveryChannel,
      maskedDestination: recovery.maskedDestination,
      matchedOrdersCount: recovery.matchedOrdersCount,
      expiresInMinutes: RECOVERY_TTL_MINUTES,
      message:
        parsed.deliveryChannel === 'email'
          ? `We triggered a fresh confirmation email with your Festival Pass and Invoice download links to ${recovery.maskedDestination}.`
          : `We sent a secure, temporary download link via SMS to ${recovery.maskedDestination}.`,
    };

    res.json(response);
  });

  async function resolveRecoveredBookings(rawToken: string): Promise<{
    expiresAt: string;
    bookings: BookingDetailResponseDTO[];
  }> {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      throw new NotFoundError(
        'This ticket download link is invalid. Please request a fresh link on Find My Ticket.',
        'INVALID_RECOVERY_TOKEN',
      );
    }

    const result = await store.getBookingsByRecoveryToken(sha256Hex(trimmed), clock.now());
    if (result.status === 'invalid') {
      throw new NotFoundError(
        'This ticket download link is invalid. Please request a fresh link on Find My Ticket.',
        'INVALID_RECOVERY_TOKEN',
      );
    }
    if (result.status === 'expired') {
      throw new GoneError(
        'RECOVERY_TOKEN_EXPIRED',
        'This temporary ticket download link has expired. Please request a fresh link on Find My Ticket.',
      );
    }
    return {
      expiresAt: result.expiresAt,
      bookings: result.bookings,
    };
  }

  // Temporary Token-Protected Ticket & Invoice Access (opened from Email / SMS link)
  api.get('/tickets/access/:token', async (req, res) => {
    const resolved = await resolveRecoveredBookings(req.params.token);
    const dto: TicketAccessResponseDTO = {
      expiresAt: resolved.expiresAt,
      bookings: resolved.bookings,
    };
    res.json(dto);
  });

  api.get('/tickets/access/:token/bookings/:bookingId/passes.pdf', async (req, res) => {
    const resolved = await resolveRecoveredBookings(req.params.token);
    const detail = resolved.bookings.find((b) => b.bookingId === req.params.bookingId);
    if (!detail) {
      throw new NotFoundError('Booking not found for this recovery link.');
    }

    const attendeeIdFilter =
      typeof req.query.attendeeId === 'string' ? req.query.attendeeId : undefined;
    const targetPasses = attendeeIdFilter
      ? detail.passes.filter((p) => p.attendeeId === attendeeIdFilter)
      : detail.passes;

    if (targetPasses.length === 0) {
      throw new NotFoundError('Requested passholder not found in this booking.');
    }

    const pdfBuffer = await generateBoardingPassesPdf(detail, targetPasses);
    const filename =
      targetPasses.length === 1
        ? `Sharad-Utsav-Pass-${targetPasses[0]!.passCode}.pdf`
        : `Sharad-Utsav-Passes-${detail.reference}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuffer);
  });

  api.get('/tickets/access/:token/bookings/:bookingId/invoice.pdf', async (req, res) => {
    const resolved = await resolveRecoveredBookings(req.params.token);
    const detail = resolved.bookings.find((b) => b.bookingId === req.params.bookingId);
    if (!detail || !detail.invoice) {
      throw new NotFoundError('Invoice not found for this recovery link.');
    }

    const pdfBuffer = await generateInvoicePdf(detail);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Invoice-${detail.invoice.invoiceNumber}.pdf"`,
    );
    res.send(pdfBuffer);
  });

  // Scheduled Maintenance (Cron)
  api.get('/cron/maintenance', async (req, res) => {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (cronSecret) {
      const auth = req.header('Authorization');
      if (auth !== `Bearer ${cronSecret}`) {
        throw new UnauthorizedError('Invalid cron secret.');
      }
    }
    const holdsReleased = await store.releaseExpiredHolds(clock.now());
    res.json({ holdsReleased, timestamp: clock.nowIso() });
  });

  app.use('/api', api);

  // Unknown API route handler
  app.use('/api', (_req, _res, next) => {
    next(new NotFoundError('API endpoint not found.'));
  });

  // Central Express 5 Error Handler
  app.use(
    (err: unknown, req: RequestWithContext, res: Response, _next: NextFunction): void => {
      if (err instanceof AppError) {
        res.status(err.statusCode).json({
          error: {
            code: err.code,
            message: err.message,
            requestId: req.requestId,
            issues: err.issues,
          },
        });
        return;
      }

      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({
          error: {
            code: 'MALFORMED_JSON',
            message: 'Request body contains malformed JSON.',
            requestId: req.requestId,
          },
        });
        return;
      }

      console.error(`[api-error] requestId=${req.requestId ?? 'unknown'}`, err);
      res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected server error occurred. Please try again.',
          requestId: req.requestId,
        },
      });
    },
  );

  return app;
}
