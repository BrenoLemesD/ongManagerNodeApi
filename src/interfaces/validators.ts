import { z } from "zod";

/**
 * Campos reutilizados pelos schemas.
 *
 * Todo texto tem tamanho máximo: sem isso, um único POST gravava megabytes no banco
 * e nos e-mails. As datas são conferidas aqui porque new Date("abc") chegava ao
 * Prisma e virava erro 500.
 */

/** Texto sem espaços nas pontas e com limite de tamanho. */
export const text = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres`);

/** Identificador (cuid, token) vindo do cliente. */
export const idField = z.string().trim().min(1, "Identificador obrigatório").max(64, "Identificador inválido");

const isValidDate = (value: string) => !Number.isNaN(Date.parse(value));

/** Data obrigatória, em qualquer formato que o Date entenda (ISO, YYYY-MM-DD). */
export const dateField = z.string().trim().min(1, "Data é obrigatória").max(40).refine(isValidDate, "Data inválida");

/** Data opcional: aceita vazio, que o serviço trata como "sem data". */
export const optionalDateField = z
  .string()
  .trim()
  .max(40)
  .refine((value) => value === "" || isValidDate(value), "Data inválida");
