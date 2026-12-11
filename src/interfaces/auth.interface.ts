import { z } from "zod";
import { text } from "./validators.js";

// Senha forte: mínimo 8 caracteres, com maiúscula, minúscula, número e caractere especial
export const strongPassword = z
  .string()
  .min(8, "A senha deve ter no mínimo 8 caracteres")
  .max(40, "A senha não pode exceder 40 caracteres")
  .regex(/[A-Z]/, "A senha deve conter ao menos uma letra maiúscula")
  .regex(/[a-z]/, "A senha deve conter ao menos uma letra minúscula")
  .regex(/\d/, "A senha deve conter ao menos um número")
  .regex(/[^A-Za-z0-9]/, "A senha deve conter ao menos um caractere especial");

/** Senha digitada para conferir (login, senha atual): só limita o tamanho. */
const passwordInput = z.string().min(1, "Senha é obrigatória").max(100, "Senha inválida");

/** E-mail sem espaços e em minúsculas, como fica gravado no banco. */
export const emailField = z.string().trim().toLowerCase().max(254, "E-mail muito longo").email("E-mail inválido");

export const personName = text(100).min(2, "Nome deve ter no mínimo 2 caracteres");
export const phoneField = text(20);
export const cnpjField = text(18);

export const sendVerificationCodeSchema = z.object({
  email: emailField,
  ongName: text(120).optional(),
});

export const registerSchema = z.object({
  name: personName,
  email: emailField,
  password: strongPassword,
  ongName: text(120).optional(),
  ongCnpj: cnpjField.optional(),
  code: z.string().trim().regex(/^\d{6}$/, "O código de verificação deve ter 6 dígitos"),
});

export const loginSchema = z.object({
  email: emailField,
  password: passwordInput,
});

export const updateProfileSchema = z.object({
  name: personName.optional(),
  email: emailField.optional(),
  phone: phoneField.optional().nullable(),
  oldPassword: passwordInput.optional(),
  newPassword: strongPassword.optional(),
});

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, "Token de recuperação é obrigatório").max(128, "Token inválido"),
  newPassword: strongPassword,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SendVerificationCodeInput = z.infer<typeof sendVerificationCodeSchema>;

export interface AuthResponse {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  token: string;
}
