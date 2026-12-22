import { z } from "zod";
import { emailField } from "./auth.interface.js";
import { amount } from "./financial.interface.js";
import { text, idField, dateField, dateRangeQuery, isValidDocument } from "./validators.js";

export const DONATION_METHODS = ["pix", "dinheiro", "transferencia", "cartao", "boleto", "outro"] as const;
export const DONATION_STATUS = ["pendente", "aprovada", "recusada"] as const;

/** Campo opcional de formulário: vazio vira null. */
const emptyToNull = (value: string) => (value === "" ? null : value);

/** CPF ou CNPJ opcional. Aceita com ou sem máscara e guarda só os dígitos. */
const documentField = text(18)
  .transform((value) => value.replace(/\D/g, ""))
  .refine((value) => value === "" || isValidDocument(value), "CPF ou CNPJ inválido")
  .transform(emptyToNull);

/** Criação e edição usam o mesmo formulário, enviado por inteiro. */
export const donorSchema = z.object({
  name: text(120).min(2, "Nome do doador deve ter no mínimo 2 caracteres"),
  type: z.enum(["pf", "pj"]),
  document: documentField.default(null),
  email: z.union([z.literal(""), emailField]).transform(emptyToNull).default(null),
  phone: text(20).transform(emptyToNull).default(null),
  notes: text(1000).transform(emptyToNull).default(null),
});

const paging = {
  skip: z.coerce.number().int().min(0, "skip inválido").default(0),
  take: z.coerce.number().int().min(1, "take inválido").max(100, "take deve ser no máximo 100").default(20),
  search: text(120).optional(),
};

export const listDonorsQuerySchema = z.object({
  ...paging,
  /** CPF ou CNPJ, inteiro ou parte; com ou sem máscara */
  document: text(18)
    .transform((value) => value.replace(/\D/g, ""))
    .optional(),
});

export const donationSchema = z.object({
  donorId: idField.nullable().default(null),
  eventId: idField.nullable().default(null),
  accountId: idField.nullable().default(null),
  amount,
  date: dateField,
  method: z.enum(DONATION_METHODS),
  notes: text(1000).transform(emptyToNull).default(null),
});

export const listDonationsQuerySchema = z.object({
  ...paging,
  status: z.enum(DONATION_STATUS).optional(),
  method: z.enum(DONATION_METHODS).optional(),
  donorId: idField.optional(),
  eventId: idField.optional(),
  ...dateRangeQuery,
});

/** Sem período, o resumo é do mês atual. */
export const donationSummaryQuerySchema = z.object(dateRangeQuery);

/** Aprovar, ou recusar/estornar. Não se volta para "pendente". */
export const updateDonationStatusSchema = z.object({
  status: z.enum(["aprovada", "recusada"]),
});

export type DonorInput = z.infer<typeof donorSchema>;
export type ListDonorsQuery = z.infer<typeof listDonorsQuerySchema>;
export type DonationInput = z.infer<typeof donationSchema>;
export type ListDonationsQuery = z.infer<typeof listDonationsQuerySchema>;
export type DonationSummaryQuery = z.infer<typeof donationSummaryQuerySchema>;
export type UpdateDonationStatusInput = z.infer<typeof updateDonationStatusSchema>;
