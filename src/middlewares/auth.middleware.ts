import { Request, Response, NextFunction, CookieOptions } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "./error.middleware.js";

export interface JwtPayload {
  sub: string;
  /** Impressão da senha (ver passwordFingerprint). */
  pv?: string;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const SESSION_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
};

/**
 * Impressão curta do hash da senha, gravada no token.
 *
 * Quando a senha muda, a impressão muda e os tokens emitidos antes deixam de valer:
 * trocar a senha (ou redefinir pelo e-mail) derruba as sessões abertas em outros
 * aparelhos. É um HMAC com o JWT_SECRET porque o conteúdo do JWT é legível.
 */
export function passwordFingerprint(passwordHash: string): string {
  return crypto.createHmac("sha256", env.JWT_SECRET).update(passwordHash).digest("base64url").slice(0, 22);
}

export function signSessionToken(user: { id: string; password: string }): string {
  return jwt.sign({ sub: user.id, pv: passwordFingerprint(user.password) }, env.JWT_SECRET, { expiresIn: "7d" });
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie("token", token, { ...SESSION_COOKIE_OPTIONS, maxAge: SESSION_TTL_MS });
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role?: string;
      };
    }
  }
}

export async function authMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    req.user = await authenticate(req);
    next();
  } catch (error) {
    next(error);
  }
}

async function authenticate(req: Request): Promise<NonNullable<Request["user"]>> {
  let token: string | undefined = req.cookies?.token;

  if (!token && req.headers.authorization) {
    const parts = req.headers.authorization.split(" ");
    if (parts.length === 2 && parts[0] === "Bearer") {
      token = parts[1];
    }
  }

  if (!token) {
    throw new AppError("Não autorizado. Token não fornecido.", 401);
  }

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
  } catch {
    throw new AppError("Sessão inválida ou expirada", 401);
  }

  // E-mail e perfil vêm do banco, não do token: assim uma mudança vale na hora.
  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: { id: true, email: true, role: true, password: true },
  });

  if (!user || !decoded.pv || decoded.pv !== passwordFingerprint(user.password)) {
    throw new AppError("Sessão inválida ou expirada", 401);
  }

  return { id: user.id, email: user.email, role: user.role };
}
