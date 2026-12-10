import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { sendMailSafe } from "../config/mail.js";
import { volunteerWelcomeEmailTemplate } from "../templates/emails/volunteerWelcome.template.js";
import { memberRoleUpdatedEmailTemplate } from "../templates/emails/memberRoleUpdated.template.js";
import { CreateOngInput, UpdateOngInput, CreateVolunteerInput, AddMemberInput, UpdateMemberRoleInput } from "../interfaces/ong.interface.js";
import { AppError } from "../middlewares/error.middleware.js";
import {
  getOngAccess,
  requireManager,
  isSuperAdmin,
  getAllRolePermissions,
  ROLE_LABELS,
  type ConfigurableRole,
  type RolePermissions,
} from "./access.service.js";
import { createDefaultCategories } from "./financialCategory.service.js";

/** Validade do link de convite. */
const INVITE_TTL_DAYS = 7;

export class OngService {
  async createOng(userId: string, data: CreateOngInput) {
    return prisma.$transaction(async (tx) => {
      const ong = await tx.ong.create({
        data: {
          name: data.name,
          cnpj: data.cnpj || null,
          description: data.description,
        },
      });

      // Quem cria a organização é o gestor dela
      await tx.userOng.create({ data: { userId, ongId: ong.id, role: "gestor" } });
      await createDefaultCategories(tx, ong.id);

      return ong;
    });
  }

  async updateOng(ongId: string, userId: string, data: UpdateOngInput) {
    requireManager(await getOngAccess(userId, ongId), "Apenas o gestor pode editar os dados da organização.");

    const updatedOng = await prisma.ong.update({
      where: { id: ongId },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.cnpj !== undefined && { cnpj: data.cnpj }),
        ...(data.description !== undefined && { description: data.description }),
      },
    });

    return updatedOng;
  }

  async deleteOng(ongId: string, userId: string) {
    requireManager(await getOngAccess(userId, ongId), "Apenas o gestor pode excluir a organização.");

    // Soft delete: marca active como false
    await prisma.ong.update({
      where: { id: ongId },
      data: { active: false },
    });

    return { message: "Organização desativada com sucesso (Soft Delete)." };
  }

  async getUserOngs(userId: string) {
    // O administrador do sistema enxerga todas as organizações ativas
    if (await isSuperAdmin(userId)) {
      const [ongs, memberships] = await Promise.all([
        prisma.ong.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
        prisma.userOng.findMany({ where: { userId, active: true } }),
      ]);
      const roleByOng = new Map(memberships.map((m) => [m.ongId, m.role]));
      return ongs.map((ong) => ({ ...ong, role: roleByOng.get(ong.id) ?? "superadmin" }));
    }

    const userOngs = await prisma.userOng.findMany({
      where: {
        userId,
        active: true,
        ong: { active: true },
      },
      include: {
        ong: true,
      },
    });

    return userOngs.map((uo) => ({
      ...uo.ong,
      role: uo.role,
    }));
  }

  async getOngById(userId: string, ongId: string) {
    const access = await getOngAccess(userId, ongId);

    const ong = await prisma.ong.findFirst({
      where: { id: ongId, active: true },
      include: {
        members: {
          where: { active: true },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!ong) {
      throw new AppError("Organização não encontrada ou inativa.", 404);
    }

    return {
      ...ong,
      userRole: access.role,
      isSuperAdmin: access.isSuperAdmin,
      isManager: access.isManager,
      permissions: access.permissions,
    };
  }

  async getOngMembers(userId: string, ongId: string) {
    await getOngAccess(userId, ongId);

    const members = await prisma.userOng.findMany({
      where: { ongId, active: true },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    return members;
  }

  async createVolunteer(userId: string, ongId: string, data: CreateVolunteerInput) {
    requireManager(await getOngAccess(userId, ongId), "Apenas o gestor pode cadastrar voluntários.");

    let user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user) {
      const hashedPassword = await bcrypt.hash(data.password, 10);
      user = await prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          password: hashedPassword,
        },
      });
    }

    const existingMembership = await prisma.userOng.findUnique({
      where: {
        userId_ongId: {
          userId: user.id,
          ongId,
        },
      },
    });

    if (existingMembership) {
      if (!existingMembership.active) {
        const reactivated = await prisma.userOng.update({
          where: { id: existingMembership.id },
          data: { active: true, role: "member" },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        });
        return reactivated;
      }
      throw new AppError("Este usuário já é membro ativo desta organização.", 400);
    }

    const membership = await prisma.userOng.create({
      data: {
        userId: user.id,
        ongId,
        role: "member",
        active: true,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    try {
      const ong = await prisma.ong.findUnique({ where: { id: ongId }, select: { name: true } });
      const loginUrl = `${env.FRONTEND_URL || "http://localhost:5173"}/`;

      if (membership.user?.email) {
        const html = volunteerWelcomeEmailTemplate({
          userName: membership.user.name,
          ongName: ong?.name || "Sua organização",
          userEmail: membership.user.email,
          roleTitle: "Voluntário(a)",
          loginUrl,
        });

        sendMailSafe({
          to: membership.user.email,
          subject: `[Boas-vindas] Você agora faz parte da organização ${ong?.name || "SocialElo"}`,
          html,
        });
      }
    } catch (err) {
      console.error("[VOLUNTEER][EMAIL] Erro ao enviar e-mail de boas-vindas:", err);
    }

    return membership;
  }

  async addMember(adminUserId: string, ongId: string, data: AddMemberInput) {
    requireManager(await getOngAccess(adminUserId, ongId), "Apenas o gestor pode adicionar membros.");

    const membership = await prisma.userOng.create({
      data: {
        userId: data.userId,
        ongId,
        role: data.role,
        active: true,
      },
    });

    return membership;
  }

  async updateMemberRole(adminUserId: string, ongId: string, memberId: string, newRole: "gestor" | "finance_manager" | "member") {
    requireManager(await getOngAccess(adminUserId, ongId), "Apenas o gestor pode alterar funções de membros.");

    const targetMember = await prisma.userOng.findUnique({
      where: { id: memberId },
    });

    if (!targetMember || targetMember.ongId !== ongId || !targetMember.active) {
      throw new AppError("Membro ativo não encontrado nesta organização.", 404);
    }

    // A organização precisa manter pelo menos 1 gestor ativo
    if (targetMember.role === "gestor" && newRole !== "gestor") {
      const managerCount = await prisma.userOng.count({
        where: { ongId, role: "gestor", active: true },
      });

      if (managerCount <= 1) {
        throw new AppError("A organização precisa de pelo menos 1 gestor. Promova outra pessoa antes de mudar este cargo.", 400);
      }
    }

    const updated = await prisma.userOng.update({
      where: { id: memberId },
      data: { role: newRole },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    try {
      const ong = await prisma.ong.findUnique({ where: { id: ongId }, select: { name: true } });
      const dashboardUrl = `${env.FRONTEND_URL || "http://localhost:5173"}/dashboard`;


      if (updated.user?.email) {
        const html = memberRoleUpdatedEmailTemplate({
          userName: updated.user.name,
          ongName: ong?.name || "Sua organização",
          newRoleLabel: ROLE_LABELS[newRole] || newRole,
          dashboardUrl,
        });

        sendMailSafe({
          to: updated.user.email,
          subject: `[Atualização de Cargo] Seu cargo na organização ${ong?.name || "SocialElo"} foi atualizado`,
          html,
        });
      }
    } catch (err) {
      console.error("[ROLE][EMAIL] Erro ao enviar e-mail de cargo atualizado:", err);
    }

    return updated;
  }

  async removeMember(adminUserId: string, ongId: string, memberId: string) {
    requireManager(await getOngAccess(adminUserId, ongId), "Apenas o gestor pode inativar membros.");

    const targetMember = await prisma.userOng.findUnique({
      where: { id: memberId },
    });

    if (!targetMember || targetMember.ongId !== ongId || !targetMember.active) {
      throw new AppError("Membro ativo não encontrado nesta organização.", 404);
    }

    // Não deixa a organização sem gestor
    if (targetMember.role === "gestor") {
      const managerCount = await prisma.userOng.count({
        where: { ongId, role: "gestor", active: true },
      });

      if (managerCount <= 1) {
        throw new AppError("Ação bloqueada: a organização precisa ter pelo menos 1 gestor ativo.", 400);
      }
    }

    // Soft delete: inativa o membro
    await prisma.userOng.update({
      where: { id: memberId },
      data: { active: false },
    });

    return { message: "Membro inativado com sucesso" };
  }

  /**
   * Link de convite da organização. Vale INVITE_TTL_DAYS dias.
   * Sem `renew`, devolve o link que ainda vale (não invalida o que já foi compartilhado);
   * com `renew`, expira todos os anteriores e cria um novo.
   */
  async generateInviteLink(ongId: string, userId: string, renew = false) {
    requireManager(await getOngAccess(userId, ongId), "Apenas o gestor pode gerar links de convite.");

    const now = new Date();

    let invite = renew
      ? null
      : await prisma.ongInviteToken.findFirst({
          where: { ongId, expiresAt: { gt: now } },
          orderBy: { createdAt: "desc" },
        });

    if (!invite) {
      invite = await prisma.$transaction(async (tx) => {
        // Links antigos param de funcionar
        await tx.ongInviteToken.updateMany({
          where: { ongId, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          data: { expiresAt: now },
        });
        return tx.ongInviteToken.create({
          data: {
            ongId,
            token: crypto.randomBytes(24).toString("hex"),
            expiresAt: new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
          },
        });
      });
    }

    const frontendUrl = env.FRONTEND_URL || "http://localhost:5173";
    const inviteUrl = `${frontendUrl}/join?token=${invite.token}`;

    return {
      inviteUrl,
      token: invite.token,
      createdAt: invite.createdAt,
      expiresAt: invite.expiresAt,
    };
  }

  async getInviteDetails(token: string) {
    const invite = await prisma.ongInviteToken.findUnique({
      where: { token },
      include: {
        ong: {
          select: { id: true, name: true, description: true, active: true },
        },
      },
    });

    // Convite sem validade (criado antes da expiração existir) também não vale mais
    if (!invite || !invite.ong || !invite.ong.active || !invite.expiresAt || invite.expiresAt <= new Date()) {
      throw new AppError("Link de convite inválido ou expirado. Peça um novo link ao gestor.", 404);
    }

    return {
      ong: invite.ong,
      token: invite.token,
    };
  }

  async acceptInvite(userId: string, token: string) {
    const inviteDetails = await this.getInviteDetails(token);

    const existingMembership = await prisma.userOng.findUnique({
      where: {
        userId_ongId: {
          userId,
          ongId: inviteDetails.ong.id,
        },
      },
    });

    if (existingMembership) {
      // Quem foi inativado pelo gestor não volta sozinho pelo link: só o gestor reativa
      if (!existingMembership.active) {
        throw new AppError(
          "Seu acesso a esta organização foi encerrado pelo gestor. Peça para ele reativar seu cadastro.",
          403,
        );
      }
      return { message: "Você já é membro ativo desta organização.", ongId: inviteDetails.ong.id };
    }

    await prisma.userOng.create({
      data: {
        userId,
        ongId: inviteDetails.ong.id,
        role: "member",
        active: true,
      },
    });

    return { message: "Convite aceito com sucesso! Você agora é membro da organização.", ongId: inviteDetails.ong.id };
  }

  async getDashboardStats(userId: string, ongId: string) {
    const access = await getOngAccess(userId, ongId);
    const { permissions } = access;
    // Contagem de tarefas segue o que o cargo enxerga no quadro
    const taskWhere = permissions.tasksScope === "all" ? { ongId } : { ongId, assignedToId: userId };

    const [
      totalMembers,
      completedTasks,
      pendingTasks,
      totalTasks,
      activeEvents,
      financialTransactions,
    ] = await Promise.all([
      prisma.userOng.count({
        where: { ongId, active: true },
      }),
      prisma.kanbanTask.count({
        where: { ...taskWhere, status: "concluido" },
      }),
      prisma.kanbanTask.count({
        where: { ...taskWhere, status: { not: "concluido" } },
      }),
      prisma.kanbanTask.count({
        where: taskWhere,
      }),
      prisma.event.count({
        where: { ongId, status: "ativo" },
      }),
      permissions.finance === "none"
        ? Promise.resolve([] as { type: string; amount: unknown; status: string }[])
        : prisma.financial.findMany({
            where: { ongId },
            select: { type: true, amount: true, status: true },
          }),
    ]);

    let totalReceitas = 0;
    let totalDespesas = 0;

    for (const t of financialTransactions) {
      // Saldo considera apenas lançamentos confirmados
      if (t.status !== "confirmado") continue;
      const amount = Number(t.amount);
      if (t.type === "receita") {
        totalReceitas += amount;
      } else if (t.type === "despesa") {
        totalDespesas += amount;
      }
    }

    return {
      totalMembers,
      completedTasks,
      pendingTasks,
      totalTasks,
      activeEvents,
      // null quando o cargo não tem acesso ao financeiro
      financial: permissions.finance === "none" ? null : {
        totalReceitas,
        totalDespesas,
        balance: totalReceitas - totalDespesas,
        totalTransactions: financialTransactions.length,
      },
    };
  }

  /** Permissões configuradas para cada cargo (o gestor sempre tem acesso total). */
  async getRolePermissions(userId: string, ongId: string) {
    requireManager(await getOngAccess(userId, ongId), "Apenas o gestor pode ver as permissões dos cargos.");
    return getAllRolePermissions(ongId);
  }

  async updateRolePermissions(userId: string, ongId: string, role: ConfigurableRole, permissions: RolePermissions) {
    requireManager(await getOngAccess(userId, ongId), "Apenas o gestor pode alterar as permissões dos cargos.");

    await prisma.ongRolePermission.upsert({
      where: { ongId_role: { ongId, role } },
      create: { ongId, role, ...permissions },
      update: permissions,
    });

    return getAllRolePermissions(ongId);
  }
}
