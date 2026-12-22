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

/** Confere os dois dígitos verificadores de um CPF ou CNPJ (só números). */
function hasValidCheckDigits(digits: string, maxWeight: number) {
  if (/^(\d)\1+$/.test(digits)) return false;
  return [2, 1].every((fromEnd) => {
    const position = digits.length - fromEnd;
    let sum = 0;
    let weight = 2;
    for (let i = position - 1; i >= 0; i--) {
      sum += Number(digits[i]) * weight;
      weight = weight === maxWeight ? 2 : weight + 1;
    }
    const rest = sum % 11;
    return Number(digits[position]) === (rest < 2 ? 0 : 11 - rest);
  });
}

export function isValidDocument(digits: string) {
  if (digits.length === 11) return hasValidCheckDigits(digits, 11);
  if (digits.length === 14) return hasValidCheckDigits(digits, 9);
  return false;
}

/** Data opcional: aceita vazio, que o serviço trata como "sem data". */
export const optionalDateField = z
  .string()
  .trim()
  .max(40)
  .refine((value) => value === "" || isValidDate(value), "Data inválida");

/** Filtro de período das listagens. O front manda o início e o fim do dia já no fuso de quem filtra. */
export const dateRangeQuery = {
  startDate: optionalDateField.optional(),
  endDate: optionalDateField.optional(),
};

/** Período em formato de filtro do Prisma; undefined quando nenhuma das datas veio. */
export function dateRangeWhere(range: { startDate?: string; endDate?: string }) {
  if (!range.startDate && !range.endDate) return undefined;
  return {
    ...(range.startDate && { gte: new Date(range.startDate) }),
    ...(range.endDate && { lte: new Date(range.endDate) }),
  };
}
