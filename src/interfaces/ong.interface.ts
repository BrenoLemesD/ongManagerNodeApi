import { z } from "zod";
import { strongPassword, emailField, personName, cnpjField } from "./auth.interface.js";
import { text } from "./validators.js";

const ongName = text(120).min(3, "Nome da organização deve ter no mínimo 3 caracteres");

export const createOngSchema = z.object({
  name: ongName,
  cnpj: cnpjField.optional(),
  description: text(1000).optional(),
});

export const updateOngSchema = z.object({
  name: ongName.optional(),
  cnpj: cnpjField.optional(),
  description: text(1000).optional(),
});

export const createVolunteerSchema = z.object({
  name: personName,
  email: emailField,
  password: strongPassword,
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
    donations: z.enum(["none", "view", "manage"]),
  }),
});

export type CreateOngInput = z.infer<typeof createOngSchema>;
export type UpdateOngInput = z.infer<typeof updateOngSchema>;
export type CreateVolunteerInput = z.infer<typeof createVolunteerSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
