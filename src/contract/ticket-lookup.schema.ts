import { z } from 'zod';
import { BookingDetailResponseSchema } from './booking.schema';

export const DeliveryChannelSchema = z.enum(['email', 'sms']);

export const FindTicketLookupRequestSchema = z.object({
  email: z.string().trim().email('Enter the email address used during checkout.'),
  phoneLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Enter the last 4 digits of the phone number used during checkout.'),
  deliveryChannel: DeliveryChannelSchema.default('email'),
});

export const FindTicketLookupResponseSchema = z.object({
  dispatched: z.literal(true),
  deliveryChannel: DeliveryChannelSchema,
  maskedDestination: z.string(),
  matchedOrdersCount: z.number().int().positive(),
  expiresInMinutes: z.number().int().positive(),
  message: z.string(),
});

export const TicketAccessResponseSchema = z.object({
  expiresAt: z.string(),
  bookings: z.array(BookingDetailResponseSchema),
});

export type DeliveryChannel = z.infer<typeof DeliveryChannelSchema>;
export type FindTicketLookupRequestDTO = z.infer<typeof FindTicketLookupRequestSchema>;
export type FindTicketLookupResponseDTO = z.infer<typeof FindTicketLookupResponseSchema>;
export type TicketAccessResponseDTO = z.infer<typeof TicketAccessResponseSchema>;
