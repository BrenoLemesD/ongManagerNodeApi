import { z } from "zod";
import { text, dateField, optionalDateField, dateRangeQuery } from "./validators.js";
import { emailField, personName, phoneField } from "./auth.interface.js";

const eventTitle = text(150).min(1, "Título é obrigatório");
const maxTickets = z.coerce
  .number()
  .int()
  .min(1, "A quantidade de ingressos deve ser de no mínimo 1")
  .max(100000, "Quantidade de ingressos muito alta");
/** A cor entra no CSS da página pública: só aceita #RRGGBB. */
const primaryColor = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida (use o formato #RRGGBB)");
/** Só links http(s): a imagem aparece na página pública do evento. */
const bannerUrl = text(500)
  .url("Link da imagem inválido")
  .refine((value) => /^https?:\/\//i.test(value), "O link da imagem deve começar com http:// ou https://");

export const createEventSchema = z.object({
  title: eventTitle,
  description: text(5000).min(1, "Descrição do evento é obrigatória"),
  date: dateField,
  location: text(200).optional(),
  maxTickets,
  hasLandingPage: z.boolean().optional().default(false),
  landingTemplate: z.enum(["modern", "warm", "minimal"]).optional().default("modern"),
  primaryColor: primaryColor.optional().default("#0F766E"),
  bannerUrl: bannerUrl.optional(),
  ctaText: text(60).optional().default("Garantir meu Ingresso"),
});

export const updateEventSchema = z.object({
  title: eventTitle.optional(),
  description: text(5000).optional(),
  date: optionalDateField.optional(),
  location: text(200).optional(),
  maxTickets: maxTickets.optional(),
  status: z.enum(["ativo", "encerrado", "cancelado"]).optional(),
  hasLandingPage: z.boolean().optional(),
  landingTemplate: z.enum(["modern", "warm", "minimal"]).optional(),
  primaryColor: primaryColor.optional(),
  bannerUrl: bannerUrl.optional(),
  ctaText: text(60).optional(),
});

export const registerGuestSchema = z.object({
  name: personName,
  email: emailField,
  phone: phoneField.optional(),
});

export const updateGuestStatusSchema = z.object({
  status: z.enum(["confirmado", "presente", "cancelado"]),
});

/** Filtros da lista de convidados. Sem isto, ?status[not]=x chegava ao Prisma como operador. */
export const listGuestsQuerySchema = z.object({
  search: text(150).optional(),
  status: z.enum(["todos", "confirmado", "presente", "cancelado"]).or(z.literal("")).optional(),
});

/** Período pela data do evento. */
export const listEventsQuerySchema = z.object(dateRangeQuery);

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type RegisterGuestInput = z.infer<typeof registerGuestSchema>;
export type UpdateGuestStatusInput = z.infer<typeof updateGuestStatusSchema>;
