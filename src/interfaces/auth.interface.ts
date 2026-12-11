import { z } from "zod";

// Senha forte: mínimo 8 caracteres, com maiúscula, minúscula, número e caractere especial
export const strongPassword = z
  .string()
  .min(8, "A senha deve ter no mínimo 8 caracteres")
  .max(40, "A senha não pode exceder 40 caracteres")
  .regex(/[A-Z]/, "A senha deve conter ao menos uma letra maiúscula")
  .regex(/[a-z]/, "A senha deve conter ao menos uma letra minúscula")
  .regex(/\d/, "A senha deve conter ao menos um número")
  .regex(/[^A-Za-z0-9]/, "A senha deve conter ao menos um caractere especial");

/** E-mail sem espaços e em minúsculas, como fica gravado no banco. */
export const emailField = z.string().trim().toLowerCase().email("E-mail inválido");

export const sendVerificationCodeSchema = z.object({
  email: emailField,
  ongName: z.string().optional(),
});

export const registerSchema = z.object({
  name: z.string().min(2, "Nome deve ter no mínimo 2 caracteres"),
  email: emailField,
  password: strongPassword,
  ongName: z.string().optional(),
  ongCnpj: z.string().optional(),
  code: z.string().length(6, "O código de verificação deve ter 6 dígitos"),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Senha é obrigatória"),
});

export const updateProfileSchema = z.object({
  name: z.string().min(2, "Nome deve ter no mínimo 2 caracteres").optional(),
  email: emailField.optional(),
  phone: z.string().optional().nullable(),
  oldPassword: z.string().optional(),
  newPassword: strongPassword.optional(),
});

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Token de recuperação é obrigatório"),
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
