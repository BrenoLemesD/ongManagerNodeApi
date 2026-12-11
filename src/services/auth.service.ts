import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { sendMailSafe, SendMailOptions } from "../config/mail.js";
import { resetPasswordEmailTemplate } from "../templates/emails/resetPassword.template.js";
import { verificationCodeEmailTemplate } from "../templates/emails/verificationCode.template.js";
import { passwordChangedEmailTemplate } from "../templates/emails/passwordChanged.template.js";
import { RegisterInput, LoginInput, UpdateProfileInput, ForgotPasswordInput, ResetPasswordInput, AuthResponse, SendVerificationCodeInput } from "../interfaces/auth.interface.js";
import { AppError } from "../middlewares/error.middleware.js";
import { signSessionToken } from "../middlewares/auth.middleware.js";
import { createDefaultCategories } from "./financialCategory.service.js";

/**
 * Envia e-mail de autenticação (código/recuperação) em segundo plano.
 *
 * A resposta não espera o SMTP: o envio levava de 4 a 15 s e, no "esqueci a senha",
 * a diferença de tempo revelava se o e-mail tinha conta. Falhas ficam no log.
 * Com MAIL_DEV_FALLBACK=true (nunca em produção), o conteúdo sensível vai para o console
 * para demonstrar o sistema offline.
 */
function sendAuthMail(options: SendMailOptions, devLogMessage: string): void {
  const devFallback = env.MAIL_DEV_FALLBACK === "true" && process.env.NODE_ENV !== "production";
  if (devFallback) {
    console.log(`[AUTH][DEV] ${devLogMessage}`);
  }
  void sendMailSafe(options);
}

/** Tentativas por código de verificação: 6 dígitos não resistem a tentativas ilimitadas. */
const MAX_CODE_ATTEMPTS = 5;

function sameCode(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export class AuthService {
  async sendVerificationCode(data: SendVerificationCodeInput) {
    const cleanEmail = data.email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existingUser) {
      throw new AppError("E-mail já está em uso por outra conta", 400);
    }

    // Impede reenvio do código antes de 60 segundos
    const lastCode = await prisma.emailVerificationCode.findFirst({
      where: { email: cleanEmail, type: "register_ong" },
      orderBy: { createdAt: "desc" },
    });

    if (lastCode && Date.now() - lastCode.createdAt.getTime() < 60 * 1000) {
      throw new AppError("Aguarde 60 segundos para solicitar um novo código.", 429);
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutos

    await prisma.emailVerificationCode.deleteMany({
      where: {
        email: cleanEmail,
        type: "register_ong",
      },
    });

    await prisma.emailVerificationCode.create({
      data: {
        email: cleanEmail,
        code,
        type: "register_ong",
        expiresAt,
      },
    });

    const html = verificationCodeEmailTemplate({
      code,
      ongName: data.ongName,
    });

    sendAuthMail(
      { to: cleanEmail, subject: "Código de Verificação - SocialElo", html },
      `Código de verificação para ${cleanEmail}: ${code}`,
    );

    return {
      message: "Código de verificação enviado com sucesso",
      expiresInSeconds: 600,
    };
  }

  async register(data: RegisterInput): Promise<AuthResponse> {
    const cleanEmail = data.email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existingUser) {
      throw new AppError("E-mail já está em uso", 400);
    }

    const verification = await prisma.emailVerificationCode.findFirst({
      where: { email: cleanEmail, type: "register_ong" },
      orderBy: { createdAt: "desc" },
    });

    if (!verification) {
      throw new AppError("Código de verificação inválido", 400);
    }

    if (verification.expiresAt < new Date()) {
      throw new AppError("Código de verificação expirado. Por favor, solicite um novo código.", 400);
    }

    // Conta a tentativa antes de comparar, num único UPDATE: requisições em paralelo
    // não passam do limite. Esgotado, o código é apagado e é preciso pedir outro.
    const { count } = await prisma.emailVerificationCode.updateMany({
      where: { id: verification.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });

    if (count === 0) {
      await prisma.emailVerificationCode.deleteMany({ where: { id: verification.id } });
      throw new AppError("Muitas tentativas com o código errado. Solicite um novo código.", 400);
    }

    if (!sameCode(verification.code, data.code.trim())) {
      throw new AppError("Código de verificação inválido", 400);
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    // Conta, organização, vínculo e categorias entram juntos: se algo falhar no meio,
    // nada fica gravado (antes sobrava a conta sem organização e o e-mail ficava "em uso").
    const user = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: cleanEmail,
          password: hashedPassword,
        },
      });

      if (data.ongName && data.ongName.trim() !== "") {
        const ong = await tx.ong.create({
          data: {
            name: data.ongName,
            cnpj: data.ongCnpj || null,
            description: `Organização criada por ${user.name}`,
          },
        });

        // Quem cadastra a organização é o gestor dela
        await tx.userOng.create({
          data: {
            userId: user.id,
            ongId: ong.id,
            role: "gestor",
          },
        });
        await createDefaultCategories(tx, ong.id);
      }

      // Limpa os códigos de verificação após uso com sucesso
      await tx.emailVerificationCode.deleteMany({
        where: {
          email: cleanEmail,
          type: "register_ong",
        },
      });

      return user;
    });

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token: signSessionToken(user),
    };
  }

  async login(data: LoginInput): Promise<AuthResponse> {
    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user) {
      throw new AppError("Credenciais inválidas", 401);
    }

    const passwordMatch = await bcrypt.compare(data.password, user.password);

    if (!passwordMatch) {
      throw new AppError("Credenciais inválidas", 401);
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token: signSessionToken(user),
    };
  }

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new AppError("Usuário não encontrado", 404);
    }

    return user;
  }

  async updateProfile(userId: string, data: UpdateProfileInput) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError("Usuário não encontrado", 404);
    }

    const updateData: { name?: string; email?: string; phone?: string | null; password?: string } = {};

    if (data.name && data.name.trim() !== "") {
      updateData.name = data.name;
    }

    if (data.phone !== undefined) {
      updateData.phone = data.phone;
    }

    const emailChanged = !!data.email && data.email !== user.email;

    // Trocar e-mail ou senha pede a senha atual. Sem isso, quem pegasse uma sessão
    // aberta trocava o e-mail, usava o "esqueci a senha" e ficava com a conta.
    if (emailChanged || data.newPassword) {
      if (!data.oldPassword) {
        throw new AppError("Informe a senha atual para alterar o e-mail ou a senha", 400);
      }

      const passwordMatch = await bcrypt.compare(data.oldPassword, user.password);
      if (!passwordMatch) {
        throw new AppError("Senha atual incorreta", 400);
      }
    }

    if (emailChanged) {
      const existingUser = await prisma.user.findUnique({
        where: { email: data.email },
      });
      if (existingUser) {
        throw new AppError("E-mail já está em uso por outro usuário", 400);
      }
      updateData.email = data.email;
    }

    if (data.newPassword) {
      updateData.password = await bcrypt.hash(data.newPassword, 10);
    }

    const { password: newPasswordHash, ...updatedUser } = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        updatedAt: true,
        password: true,
      },
    });

    if (data.newPassword) {
      try {
        const nowFormatted = new Date().toLocaleString("pt-BR", {
          timeZone: "America/Sao_Paulo",
          dateStyle: "short",
          timeStyle: "short",
        });
        const supportUrl = `${env.FRONTEND_URL || "http://localhost:5173"}/forgot-password`;

        const html = passwordChangedEmailTemplate({
          userName: updatedUser.name,
          changedAt: nowFormatted,
          supportUrl,
        });

        sendMailSafe({
          to: updatedUser.email,
          subject: "[Segurança] Sua senha foi alterada no SocialElo",
          html,
        });
      } catch (err) {
        console.error("[AUTH][EMAIL] Erro ao enviar alerta de senha alterada:", err);
      }
    }

    // A senha nova invalida os tokens anteriores (inclusive o desta sessão): devolve um novo.
    const token = data.newPassword ? signSessionToken({ id: userId, password: newPasswordHash }) : undefined;

    return { user: updatedUser, token };
  }

  async forgotPassword(data: ForgotPasswordInput) {
    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user) {
      return { message: "Se o e-mail estiver cadastrado, um link de recuperação foi enviado." };
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora de expiração

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token,
        expiresAt,
      },
    });

    const frontendUrl = env.FRONTEND_URL || "http://localhost:5173";
    const resetUrl = `${frontendUrl}/reset-password?token=${token}`;

    const htmlContent = resetPasswordEmailTemplate({
      name: user.name,
      resetUrl,
    });

    sendAuthMail(
      { to: user.email, subject: "Recuperação de Senha - SocialElo", html: htmlContent },
      `Link de recuperação para ${user.email}: ${resetUrl}`,
    );

    return { message: "Se o e-mail estiver cadastrado, um link de recuperação foi enviado." };
  }

  async resetPassword(data: ResetPasswordInput) {
    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { token: data.token },
      include: { user: true },
    });

    if (!resetToken) {
      throw new AppError("Token de recuperação inválido ou inexistente", 400);
    }

    if (new Date() > resetToken.expiresAt) {
      await prisma.passwordResetToken.delete({ where: { id: resetToken.id } });
      throw new AppError("Token de recuperação expirou", 400);
    }

    const hashedPassword = await bcrypt.hash(data.newPassword, 10);

    await prisma.user.update({
      where: { id: resetToken.userId },
      data: { password: hashedPassword },
    });

    // Os outros links de recuperação pedidos antes também deixam de valer
    await prisma.passwordResetToken.deleteMany({
      where: { userId: resetToken.userId },
    });

    try {
      const nowFormatted = new Date().toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      });
      const supportUrl = `${env.FRONTEND_URL || "http://localhost:5173"}/forgot-password`;

      const html = passwordChangedEmailTemplate({
        userName: resetToken.user.name,
        changedAt: nowFormatted,
        supportUrl,
      });

      sendMailSafe({
        to: resetToken.user.email,
        subject: "[Segurança] Sua senha foi alterada no SocialElo",
        html,
      });
    } catch (err) {
      console.error("[AUTH][EMAIL] Erro ao enviar alerta de senha redefinida:", err);
    }

    return { message: "Senha redefinida com sucesso! Você já pode fazer login." };
  }
}
