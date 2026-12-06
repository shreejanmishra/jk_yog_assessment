import {
  BookingDetailResponseSchema,
  CreateBookingResponseSchema,
  EventCatalogResponseSchema,
  FindTicketLookupResponseSchema,
  QuoteResponseSchema,
  SimulatedEmailResponseSchema,
  SimulatePaymentResponseSchema,
  TicketAccessResponseSchema,
  type BookingDetailResponseDTO,
  type BookingIntentDTO,
  type CreateBookingRequestDTO,
  type CreateBookingResponseDTO,
  type EventCatalogResponseDTO,
  type FindTicketLookupRequestDTO,
  type FindTicketLookupResponseDTO,
  type QuoteResponseDTO,
  type SimulatedEmailResponseDTO,
  type SimulatePaymentRequestDTO,
  type SimulatePaymentResponseDTO,
  type TicketAccessResponseDTO,
} from '@contract/index';
import { httpClient } from './http';

export async function fetchEventCatalog(): Promise<EventCatalogResponseDTO> {
  const res = await httpClient.get('/event');
  return EventCatalogResponseSchema.parse(res.data);
}

export async function requestQuote(
  payload: BookingIntentDTO,
  signal?: AbortSignal,
): Promise<QuoteResponseDTO> {
  const res = await httpClient.post('/quote', payload, { signal });
  return QuoteResponseSchema.parse(res.data);
}

export async function createBooking(
  payload: CreateBookingRequestDTO,
  idempotencyKey: string,
): Promise<CreateBookingResponseDTO> {
  const res = await httpClient.post('/bookings', payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return CreateBookingResponseSchema.parse(res.data);
}

export async function fetchBookingDetail(bookingId: string): Promise<BookingDetailResponseDTO> {
  const res = await httpClient.get(`/bookings/${bookingId}`);
  return BookingDetailResponseSchema.parse(res.data);
}

export async function submitSimulatedPayment(
  bookingId: string,
  payload: SimulatePaymentRequestDTO,
): Promise<SimulatePaymentResponseDTO> {
  const res = await httpClient.post(`/bookings/${bookingId}/simulate-pay`, payload);
  return SimulatePaymentResponseSchema.parse(res.data);
}

export async function fetchSimulatedEmail(
  bookingId: string,
): Promise<SimulatedEmailResponseDTO> {
  const res = await httpClient.get(`/bookings/${bookingId}/email`);
  return SimulatedEmailResponseSchema.parse(res.data);
}

export function getPassesPdfUrl(bookingId: string, attendeeId?: string): string {
  const base = `/api/bookings/${bookingId}/passes.pdf`;
  return attendeeId ? `${base}?attendeeId=${encodeURIComponent(attendeeId)}` : base;
}

export function getInvoicePdfUrl(bookingId: string): string {
  return `/api/bookings/${bookingId}/invoice.pdf`;
}

// Public "Find My Ticket" two-factor recovery endpoints
export async function lookupTickets(
  payload: FindTicketLookupRequestDTO,
): Promise<FindTicketLookupResponseDTO> {
  const res = await httpClient.post('/tickets/lookup', payload);
  return FindTicketLookupResponseSchema.parse(res.data);
}

export async function fetchRecoveredTickets(token: string): Promise<TicketAccessResponseDTO> {
  const res = await httpClient.get(`/tickets/access/${encodeURIComponent(token)}`);
  return TicketAccessResponseSchema.parse(res.data);
}

export function getRecoveredPassesPdfUrl(
  token: string,
  bookingId: string,
  attendeeId?: string,
): string {
  const base = `/api/tickets/access/${encodeURIComponent(token)}/bookings/${encodeURIComponent(bookingId)}/passes.pdf`;
  return attendeeId ? `${base}?attendeeId=${encodeURIComponent(attendeeId)}` : base;
}

export function getRecoveredInvoicePdfUrl(token: string, bookingId: string): string {
  return `/api/tickets/access/${encodeURIComponent(token)}/bookings/${encodeURIComponent(bookingId)}/invoice.pdf`;
}
