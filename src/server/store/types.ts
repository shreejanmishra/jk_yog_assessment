import type {
  BookingDetailResponseDTO,
  CreateBookingResponseDTO,
  DeliveryChannel,
  SimulatedEmailResponseDTO,
} from '@contract/index';
import type {
  BookingMode,
  BookerIntent,
  CatalogProduct,
  PaymentMethodChoice,
  PricedQuote,
  PriorPromoRedemptionMatch,
  PromoDefinition,
  PromoParticipant,
} from '@domain/index';

export interface CreateHoldInput {
  readonly idempotencyKey: string;
  readonly requestHash: string;
  readonly mode: BookingMode;
  readonly booker: BookerIntent;
  readonly paymentMethod: PaymentMethodChoice;
  readonly quote: PricedQuote;
  readonly now: Date;
}

export interface ConfirmPaymentInput {
  readonly bookingId: string;
  readonly outcome: 'success' | 'decline' | 'cancel';
  readonly method: PaymentMethodChoice;
  readonly cardLast4?: string;
  readonly now: Date;
}

export interface RequestTicketRecoveryInput {
  readonly email: string;
  readonly phoneLast4: string;
  readonly deliveryChannel: DeliveryChannel;
  readonly rawToken: string;
  readonly tokenHash: string;
  readonly expiresInMinutes: number;
  readonly expiresAt: Date;
  readonly now: Date;
}

export interface RequestTicketRecoveryResult {
  readonly matchedOrdersCount: number;
  readonly maskedDestination: string;
  readonly simulatedSmsBody: string | null;
}

export type TicketRecoveryLookupResult =
  | { readonly status: 'invalid' }
  | { readonly status: 'expired' }
  | {
      readonly status: 'ok';
      readonly expiresAt: string;
      readonly bookings: BookingDetailResponseDTO[];
    };

export interface BookingDataStore {
  getCatalogAndPromos(): Promise<{
    products: CatalogProduct[];
    promos: PromoDefinition[];
  }>;

  releaseExpiredHolds(now: Date): Promise<number>;

  findPriorPromoRedemption(
    participants: readonly PromoParticipant[],
    now: Date,
  ): Promise<PriorPromoRedemptionMatch | null>;

  createBookingHold(input: CreateHoldInput): Promise<CreateBookingResponseDTO>;

  processSimulatedPayment(input: ConfirmPaymentInput): Promise<{
    bookingId: string;
    reference: string;
    status: 'pending_payment' | 'confirmed' | 'cancelled';
  }>;

  getBookingDetail(bookingId: string, now: Date): Promise<BookingDetailResponseDTO | null>;

  getSimulatedEmail(bookingId: string): Promise<SimulatedEmailResponseDTO | null>;

  requestTicketRecovery(
    input: RequestTicketRecoveryInput,
  ): Promise<RequestTicketRecoveryResult | null>;

  getBookingsByRecoveryToken(
    tokenHash: string,
    now: Date,
  ): Promise<TicketRecoveryLookupResult>;

  resetInventoryToDefaults(): Promise<void>;
}
