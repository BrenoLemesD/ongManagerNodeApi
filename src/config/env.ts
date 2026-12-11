import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default("3333"),
  DATABASE_URL: z.string(),
  // Segredo curto pode ser quebrado por força bruta e permitir forjar tokens
  JWT_SECRET: z.string().min(32, "JWT_SECRET deve ter pelo menos 32 caracteres"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_SECURE: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  // "true" = modo demonstração/offline: códigos e links de e-mail vão para o console e falha de envio não bloqueia
  MAIL_DEV_FALLBACK: z.string().optional(),
});

export const env = envSchema.parse(process.env);
