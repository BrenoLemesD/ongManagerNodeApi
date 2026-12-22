import { z } from "zod";
import { text, idField, optionalDateField, dateRangeQuery } from "./validators.js";

const taskTitle = text(150).min(1, "Título é obrigatório");

export const createTaskSchema = z.object({
  title: taskTitle,
  description: text(2000).optional(),
  priority: z.enum(["baixa", "media", "alta", "urgente"]).default("media"),
  deadline: optionalDateField.nullable().optional(),
  assignedToId: idField.nullable().optional(),
  eventId: idField.nullable().optional(),
});

export const updateTaskSchema = z.object({
  title: taskTitle.optional(),
  description: text(2000).optional(),
  priority: z.enum(["baixa", "media", "alta", "urgente"]).optional(),
  status: z.enum(["a_fazer", "em_andamento", "aguardando_aprovacao", "concluido"]).optional(),
  deadline: optionalDateField.nullable().optional(),
  assignedToId: idField.nullable().optional(),
  eventId: idField.nullable().optional(),
});

export const updateTaskStatusSchema = z.object({
  status: z.enum(["a_fazer", "em_andamento", "aguardando_aprovacao", "concluido"]),
});

/** Período pela data de criação da tarefa. */
export const listTasksQuerySchema = z.object(dateRangeQuery);

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;
