import { z } from "zod";
import { text, idField, dateField, optionalDateField } from "./validators.js";

/** Valor em reais: número positivo e finito ("abc" virava NaN e ia para o banco). */
export const amount = z
  .union([z.number(), z.string()])
  .transform((val) => Number(val))
  .refine((val) => Number.isFinite(val) && val > 0 && val < 1e10, "Valor inválido");

/** Valor do filtro de projeto que traz só os lançamentos sem projeto. */
export const GENERAL_PROJECT = "geral";

export const createFinancialSchema = z.object({
  type: z.enum(["receita", "despesa"]),
  amount,
  description: text(200).min(1, "Descrição é obrigatória"),
  categoryId: idField,
  projectId: idField.nullable().optional(),
  accountId: idField.nullable().optional(),
  date: dateField,
  status: z.enum(["pendente", "confirmado"]).default("confirmado"),
  notes: text(1000).optional(),
});

export const updateFinancialSchema = z.object({
  type: z.enum(["receita", "despesa"]).optional(),
  amount: amount.optional(),
  description: text(200).optional(),
  categoryId: idField.optional(),
  projectId: idField.nullable().optional(),
  accountId: idField.nullable().optional(),
  date: dateField.optional(),
  status: z.enum(["pendente", "confirmado"]).optional(),
  notes: text(1000).optional(),
});

/** Paginação: take entre 1 e 100 (antes aceitava NaN ou 1 milhão de linhas). */
export const listFinancialQuerySchema = z.object({
  skip: z.coerce.number().int().min(0, "skip inválido").default(0),
  take: z.coerce.number().int().min(1, "take inválido").max(100, "take deve ser no máximo 100").default(10),
  type: z.enum(["receita", "despesa"]).optional(),
  categoryId: idField.optional(),
  /** id do projeto, ou "geral" para os lançamentos sem projeto */
  projectId: idField.optional(),
  accountId: idField.optional(),
  status: z.enum(["pendente", "confirmado"]).optional(),
  startDate: optionalDateField.optional(),
  endDate: optionalDateField.optional(),
  orderBy: z.enum(["date", "amount", "createdAt"]).optional().default("date"),
  orderDir: z.enum(["asc", "desc"]).optional().default("desc"),
});

export const exportFinancialQuerySchema = listFinancialQuerySchema.extend({
  format: z.enum(["csv", "pdf"]).default("csv"),
});

export const summaryFinancialQuerySchema = z.object({
  projectId: idField.optional(),
  accountId: idField.optional(),
  startDate: optionalDateField.optional(),
  endDate: optionalDateField.optional(),
});

export const createCategorySchema = z.object({
  type: z.enum(["receita", "despesa"]),
  name: z.string().trim().min(2, "Nome da categoria deve ter no mínimo 2 caracteres").max(40, "Nome muito longo"),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2, "Nome da categoria deve ter no mínimo 2 caracteres").max(40, "Nome muito longo"),
});

const projectName = z.string().trim().min(2, "Nome do projeto deve ter no mínimo 2 caracteres").max(80, "Nome muito longo");

export const createProjectSchema = z.object({ name: projectName });

export const updateProjectSchema = z.object({
  name: projectName.optional(),
  active: z.boolean().optional(),
});

export const BANK_ACCOUNT_TYPES = ["corrente", "poupanca", "caixa", "aplicacao", "outro"] as const;

/** Campo opcional de formulário: vazio vira null. */
const optionalText = (max: number) => text(max).transform((value) => (value === "" ? null : value));

/** Saldo inicial pode ser zero ou negativo (conta que já começou no vermelho). */
const initialBalance = z
  .union([z.number(), z.string()])
  .transform((val) => Number(val))
  .refine((val) => Number.isFinite(val) && Math.abs(val) < 1e10, "Saldo inicial inválido");

/** Criação e edição mandam o formulário inteiro (como no doador). */
export const bankAccountSchema = z.object({
  name: z.string().trim().min(2, "Nome da conta deve ter no mínimo 2 caracteres").max(60, "Nome muito longo"),
  type: z.enum(BANK_ACCOUNT_TYPES),
  bankName: optionalText(80).default(null),
  agency: optionalText(20).default(null),
  accountNumber: optionalText(30).default(null),
  pixKey: optionalText(120).default(null),
  initialBalance: initialBalance.default(0),
  active: z.boolean().default(true),
});

export type BankAccountInput = z.infer<typeof bankAccountSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateFinancialInput = z.infer<typeof createFinancialSchema>;
export type UpdateFinancialInput = z.infer<typeof updateFinancialSchema>;
export type ListFinancialQuery = z.infer<typeof listFinancialQuerySchema>;
export type SummaryFinancialQuery = z.infer<typeof summaryFinancialQuerySchema>;
