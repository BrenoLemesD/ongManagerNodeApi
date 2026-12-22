import { prisma } from "../config/prisma.js";
import { AppError } from "../middlewares/error.middleware.js";

/**
 * Perfis e permissões
 *
 * - Plataforma: User.role = "superadmin" é o dono do SocialElo. Entra em qualquer
 *   organização com acesso total, mesmo sem ser membro dela.
 * - Organização: UserOng.role
 *     "gestor"          quem criou/gerencia a organização. Acesso total, sempre.
 *     "finance_manager" gestor financeiro
 *     "member"          voluntário
 *   O gestor define, em OngRolePermission, o que os outros dois cargos acessam.
 */

export const ORG_ROLES = ["gestor", "finance_manager", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** Cargos cujas permissões o gestor configura. */
export const CONFIGURABLE_ROLES = ["finance_manager", "member"] as const;
export type ConfigurableRole = (typeof CONFIGURABLE_ROLES)[number];

export interface RolePermissions {
  /** Quais tarefas aparecem no quadro: todas da organização ou só as atribuídas à pessoa. */
  tasksScope: "all" | "own";
  /** Criar, editar, atribuir, concluir e excluir tarefas. */
  tasksManage: boolean;
  finance: "none" | "view" | "manage";
  events: "none" | "view" | "manage";
  /** Doadores e doações (dados pessoais: fechado por padrão para voluntários). */
  donations: "none" | "view" | "manage";
}

export const FULL_ACCESS: RolePermissions = {
  tasksScope: "all",
  tasksManage: true,
  finance: "manage",
  events: "manage",
  donations: "manage",
};

/** Padrões quando o gestor ainda não configurou o cargo (comportamento original do sistema). */
export const DEFAULT_PERMISSIONS: Record<ConfigurableRole, RolePermissions> = {
  finance_manager: { tasksScope: "own", tasksManage: false, finance: "manage", events: "view", donations: "manage" },
  member: { tasksScope: "own", tasksManage: false, finance: "view", events: "view", donations: "none" },
};

export const ROLE_LABELS: Record<string, string> = {
  gestor: "Gestor(a)",
  finance_manager: "Gestor(a) financeiro",
  member: "Voluntário(a)",
  superadmin: "Administrador(a) do sistema",
};

export interface OngAccess {
  userId: string;
  ongId: string;
  /** Cargo na organização; "gestor" para o superadmin que não é membro. */
  role: OrgRole;
  isSuperAdmin: boolean;
  /** Vínculo UserOng (null quando o superadmin acessa sem ser membro). */
  membershipId: string | null;
  permissions: RolePermissions;
  /** Gestor da organização ou superadmin. */
  isManager: boolean;
}

function toPermissions(row: { tasksScope: string; tasksManage: boolean; finance: string; events: string; donations: string }): RolePermissions {
  return {
    tasksScope: row.tasksScope === "all" ? "all" : "own",
    tasksManage: row.tasksManage,
    finance: (["none", "view", "manage"].includes(row.finance) ? row.finance : "view") as RolePermissions["finance"],
    events: (["none", "view", "manage"].includes(row.events) ? row.events : "view") as RolePermissions["events"],
    donations: (["none", "view", "manage"].includes(row.donations) ? row.donations : "none") as RolePermissions["donations"],
  };
}

export async function getRolePermissions(ongId: string, role: string): Promise<RolePermissions> {
  if (role === "gestor") return FULL_ACCESS;
  const configurable = (CONFIGURABLE_ROLES as readonly string[]).includes(role) ? (role as ConfigurableRole) : "member";
  const row = await prisma.ongRolePermission.findUnique({ where: { ongId_role: { ongId, role: configurable } } });
  return row ? toPermissions(row) : DEFAULT_PERMISSIONS[configurable];
}

export async function getAllRolePermissions(ongId: string): Promise<Record<ConfigurableRole, RolePermissions>> {
  const rows = await prisma.ongRolePermission.findMany({ where: { ongId } });
  const result = { ...DEFAULT_PERMISSIONS };
  for (const row of rows) {
    if ((CONFIGURABLE_ROLES as readonly string[]).includes(row.role)) {
      result[row.role as ConfigurableRole] = toPermissions(row);
    }
  }
  return result;
}

export async function isSuperAdmin(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return user?.role === "superadmin";
}

/** Resolve o acesso do usuário à organização. Lança 403 se ele não puder entrar. */
export async function getOngAccess(userId: string, ongId: string): Promise<OngAccess> {
  const [membership, superAdmin] = await Promise.all([
    prisma.userOng.findUnique({ where: { userId_ongId: { userId, ongId } } }),
    isSuperAdmin(userId),
  ]);

  const activeMember = membership && membership.active ? membership : null;

  if (!activeMember && !superAdmin) {
    throw new AppError("Acesso negado. Você não pertence a esta organização.", 403);
  }

  // Organização desativada (soft delete) não aceita mais leitura nem escrita.
  // Conferido depois do vínculo para não revelar a quem é de fora se o id existe.
  const ong = await prisma.ong.findUnique({ where: { id: ongId }, select: { active: true } });
  if (!ong || !ong.active) {
    throw new AppError("Organização não encontrada ou inativa.", 404);
  }

  const role = (activeMember?.role as OrgRole) ?? "gestor";
  const isManager = superAdmin || role === "gestor";

  return {
    userId,
    ongId,
    role,
    isSuperAdmin: superAdmin,
    membershipId: activeMember?.id ?? null,
    permissions: isManager ? FULL_ACCESS : await getRolePermissions(ongId, role),
    isManager,
  };
}

/* ---------- Verificações (lançam 403 com mensagem clara) ---------- */

export function requireManager(access: OngAccess, message = "Apenas o gestor da organização pode fazer isso.") {
  if (!access.isManager) throw new AppError(message, 403);
}

export function requireTasksManage(access: OngAccess, message = "Seu cargo não pode gerenciar tarefas.") {
  if (!access.permissions.tasksManage) throw new AppError(message, 403);
}

export function requireFinance(access: OngAccess, level: "view" | "manage") {
  const p = access.permissions.finance;
  if (p === "none" || (level === "manage" && p !== "manage")) {
    throw new AppError(
      level === "manage" ? "Seu cargo não pode alterar o financeiro." : "Seu cargo não tem acesso ao financeiro.",
      403,
    );
  }
}

export function requireEvents(access: OngAccess, level: "view" | "manage") {
  const p = access.permissions.events;
  if (p === "none" || (level === "manage" && p !== "manage")) {
    throw new AppError(
      level === "manage" ? "Seu cargo não pode alterar eventos." : "Seu cargo não tem acesso aos eventos.",
      403,
    );
  }
}

export function requireDonations(access: OngAccess, level: "view" | "manage") {
  const p = access.permissions.donations;
  if (p === "none" || (level === "manage" && p !== "manage")) {
    throw new AppError(
      level === "manage" ? "Seu cargo não pode alterar doações." : "Seu cargo não tem acesso às doações.",
      403,
    );
  }
}

/** Lançamentos financeiros guardam o vínculo (UserOng) de quem criou. */
export function requireMembership(access: OngAccess): string {
  if (!access.membershipId) {
    throw new AppError("Para registrar dados nesta organização, entre nela como membro.", 403);
  }
  return access.membershipId;
}
