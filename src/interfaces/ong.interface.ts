import { z } from "zod";
import { strongPassword } from "./auth.interface.js";

export const createOngSchema = z.object({
  name: z.string().min(3, "Nome da organização deve ter no mínimo 3 caracteres"),
  cnpj: z.string().optional(),
  description: z.string().optional(),
});

export const updateOngSchema = z.object({
  name: z.string().min(3, "Nome da organização deve ter no mínimo 3 caracteres").optional(),
  cnpj: z.string().optional(),
  description: z.string().optional(),
});

export const createVolunteerSchema = z.object({
  name: z.string().min(2, "Nome deve ter no mínimo 2 caracteres"),
  email: z.string().email("E-mail inválido"),
  password: strongPassword,
});

export const addMemberSchema = z.object({
  userId: z.string().min(1, "ID do usuário é obrigatório"),
  role: z.enum(["gestor", "finance_manager", "member"]).default("member"),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["gestor", "finance_manager", "member"]),
});

export const updateRolePermissionsSchema = z.object({
  role: z.enum(["finance_manager", "member"]),
  permissions: z.object({
    tasksScope: z.enum(["all", "own"]),
    tasksManage: z.boolean(),
    finance: z.enum(["none", "view", "manage"]),
    events: z.enum(["none", "view", "manage"]),
  }),
});

export type CreateOngInput = z.infer<typeof createOngSchema>;
export type UpdateOngInput = z.infer<typeof updateOngSchema>;
export type CreateVolunteerInput = z.infer<typeof createVolunteerSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
