import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { sendMailSafe } from "../config/mail.js";
import { taskCompletedEmailTemplate } from "../templates/emails/taskCompleted.template.js";
import { taskAssignedEmailTemplate } from "../templates/emails/taskAssigned.template.js";
import { CreateTaskInput, ListTasksQuery, UpdateTaskInput, UpdateTaskStatusInput } from "../interfaces/kanban.interface.js";
import { dateRangeWhere } from "../interfaces/validators.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getOngAccess, requireEvents, requireTasksManage, type OngAccess } from "./access.service.js";

/** Evento vinculado à tarefa: só vai na resposta para cargos que podem ver eventos. */
const eventInclude = (access: OngAccess) =>
  access.permissions.events !== "none" && { select: { id: true, title: true, date: true, status: true } };

export class KanbanService {
  private async notifyAdminsTaskCompleted(ongId: string, task: any, actorUserId: string) {
    try {
      const [admins, actor, ong] = await Promise.all([
        prisma.userOng.findMany({
          where: { ongId, role: "gestor", active: true },
          include: { user: { select: { id: true, name: true, email: true } } },
        }),
        prisma.user.findUnique({
          where: { id: actorUserId },
          select: { name: true, email: true },
        }),
        prisma.ong.findUnique({
          where: { id: ongId },
          select: { name: true },
        }),
      ]);

      const nowFormatted = new Date().toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      });

      const ongName = ong?.name || "Sua organização";
      const completedByName = actor?.name || "Membro da organização";
      const completedByEmail = actor?.email || "";
      const boardUrl = `${env.FRONTEND_URL || "http://localhost:5173"}/kanban`;

      for (const adminMembership of admins) {
        if (adminMembership.user?.email) {
          const html = taskCompletedEmailTemplate({
            adminName: adminMembership.user.name,
            ongName,
            taskTitle: task.title,
            taskDescription: task.description,
            completedByName,
            completedByEmail,
            completedAt: nowFormatted,
            taskPriority: task.priority,
            boardUrl,
          });

          sendMailSafe({
            to: adminMembership.user.email,
            subject: `[Concluída] ${task.title} - ${ongName}`,
            html,
          });
        }
      }
    } catch (err) {
      console.error("[KANBAN][EMAIL] Erro ao notificar administradores sobre tarefa concluída:", err);
    }
  }

  private async notifyUserTaskAssigned(ongId: string, task: any, assignedByUserId: string) {
    try {
      if (!task.assignedTo?.email) return;

      const [assignedBy, ong] = await Promise.all([
        prisma.user.findUnique({
          where: { id: assignedByUserId },
          select: { name: true },
        }),
        prisma.ong.findUnique({
          where: { id: ongId },
          select: { name: true },
        }),
      ]);

      const deadlineFormatted = task.deadline
        ? new Date(task.deadline).toLocaleDateString("pt-BR")
        : null;

      const ongName = ong?.name || "Sua organização";
      const boardUrl = `${env.FRONTEND_URL || "http://localhost:5173"}/kanban`;

      const html = taskAssignedEmailTemplate({
        userName: task.assignedTo.name,
        ongName,
        taskTitle: task.title,
        taskDescription: task.description,
        priority: task.priority,
        deadline: deadlineFormatted,
        assignedByName: assignedBy?.name || "Administrador",
        boardUrl,
      });

      sendMailSafe({
        to: task.assignedTo.email,
        subject: `[Nova Tarefa] ${task.title} - ${ongName}`,
        html,
      });
    } catch (err) {
      console.error("[KANBAN][EMAIL] Erro ao notificar usuário sobre tarefa atribuída:", err);
    }
  }

  private async resolveAssignedUserId(assignedToId: string | null | undefined, ongId: string): Promise<string | null> {
    if (!assignedToId || assignedToId.trim() === "") {
      return null;
    }

    const userDirect = await prisma.user.findUnique({
      where: { id: assignedToId },
    });

    if (userDirect) {
      const membership = await prisma.userOng.findUnique({
        where: {
          userId_ongId: {
            userId: userDirect.id,
            ongId,
          },
        },
      });

      if (!membership || !membership.active) {
        throw new AppError("O usuário atribuído não pertence a esta organização.", 400);
      }

      return userDirect.id;
    }

    const userOng = await prisma.userOng.findUnique({
      where: { id: assignedToId },
    });

    if (userOng && userOng.ongId === ongId && userOng.active) {
      return userOng.userId;
    }

    throw new AppError("Usuário responsável não encontrado na organização.", 404);
  }

  /** Confere que o evento é da organização e está em aberto. */
  private async resolveEventId(access: OngAccess, eventId: string): Promise<string> {
    requireEvents(access, "view");
    const event = await prisma.event.findFirst({
      where: { id: eventId, ongId: access.ongId },
      select: { id: true, status: true },
    });
    if (!event) throw new AppError("Evento não encontrado nesta organização.", 404);
    if (event.status !== "ativo") {
      throw new AppError(`Este evento está ${event.status}. Escolha um evento em aberto.`, 400);
    }
    return event.id;
  }

  async createTask(userId: string, ongId: string, data: CreateTaskInput) {
    const access = await getOngAccess(userId, ongId);
    requireTasksManage(access, "Seu cargo não pode criar tarefas.");

    const resolvedAssignedUserId = await this.resolveAssignedUserId(data.assignedToId, ongId);
    const eventId = data.eventId ? await this.resolveEventId(access, data.eventId) : null;

    const task = await prisma.kanbanTask.create({
      data: {
        title: data.title,
        description: data.description,
        priority: data.priority,
        status: "a_fazer",
        deadline: data.deadline ? new Date(data.deadline) : null,
        ongId,
        createdById: userId,
        assignedToId: resolvedAssignedUserId,
        eventId,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        event: eventInclude(access),
      },
    });

    await prisma.taskHistory.create({
      data: {
        taskId: task.id,
        actorUserId: userId,
        action: "created",
        newStatus: "a_fazer",
      },
    });

    if (task.assignedToId && task.assignedTo) {
      this.notifyUserTaskAssigned(ongId, task, userId);
    }

    return task;
  }

  async getTasks(userId: string, ongId: string, query: ListTasksQuery) {
    const access = await getOngAccess(userId, ongId);

    // O cargo define se a pessoa vê todas as tarefas ou só as atribuídas a ela
    const tasks = await prisma.kanbanTask.findMany({
      where: {
        ongId,
        ...(access.permissions.tasksScope !== "all" && { assignedToId: userId }),
        createdAt: dateRangeWhere(query),
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        event: eventInclude(access),
      },
      orderBy: [
        { priority: "desc" },
        { deadline: "asc" },
        { createdAt: "desc" },
      ],
    });

    return tasks;
  }

  async getTaskById(userId: string, ongId: string, taskId: string) {
    const access = await getOngAccess(userId, ongId);

    const task = await prisma.kanbanTask.findFirst({
      where: access.permissions.tasksScope === "all"
        ? { id: taskId, ongId }
        : { id: taskId, ongId, assignedToId: userId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        event: eventInclude(access),
        history: {
          include: {
            actor: { select: { id: true, name: true, email: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!task) {
      throw new AppError("Tarefa não encontrada.", 404);
    }

    return task;
  }

  async updateTask(userId: string, ongId: string, taskId: string, data: UpdateTaskInput) {
    const access = await getOngAccess(userId, ongId);
    requireTasksManage(access, "Seu cargo não pode editar tarefas.");

    const existingTask = await prisma.kanbanTask.findFirst({
      where: { id: taskId, ongId },
    });

    if (!existingTask) {
      throw new AppError("Tarefa não encontrada.", 404);
    }

    const resolvedAssignedUserId = data.assignedToId !== undefined
      ? await this.resolveAssignedUserId(data.assignedToId, ongId)
      : existingTask.assignedToId;

    // Só confere quando o vínculo muda: a tarefa segue editável depois que o evento encerra
    let eventId = existingTask.eventId;
    if (data.eventId !== undefined && data.eventId !== existingTask.eventId) {
      eventId = data.eventId ? await this.resolveEventId(access, data.eventId) : null;
    }

    const updatedTask = await prisma.kanbanTask.update({
      where: { id: taskId },
      data: {
        title: data.title !== undefined ? data.title : existingTask.title,
        description: data.description !== undefined ? data.description : existingTask.description,
        priority: data.priority !== undefined ? data.priority : existingTask.priority,
        status: data.status !== undefined ? data.status : existingTask.status,
        deadline: data.deadline !== undefined ? (data.deadline ? new Date(data.deadline) : null) : existingTask.deadline,
        assignedToId: resolvedAssignedUserId,
        eventId,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        event: eventInclude(access),
      },
    });

    await prisma.taskHistory.create({
      data: {
        taskId: taskId,
        actorUserId: userId,
        action: "updated",
        previousStatus: existingTask.status,
        newStatus: updatedTask.status,
      },
    });

    // Se mudou o responsável, avisa o novo responsável
    if (updatedTask.assignedToId && updatedTask.assignedToId !== existingTask.assignedToId) {
      this.notifyUserTaskAssigned(ongId, updatedTask, userId);
    }

    // Se mudou o status para concluído, avisa os gestores da organização
    if (updatedTask.status === "concluido" && existingTask.status !== "concluido") {
      this.notifyAdminsTaskCompleted(ongId, updatedTask, userId);
    }

    return updatedTask;
  }

  async updateTaskStatus(userId: string, ongId: string, taskId: string, data: UpdateTaskStatusInput) {
    const access = await getOngAccess(userId, ongId);

    const existingTask = await prisma.kanbanTask.findFirst({
      where: { id: taskId, ongId },
    });

    if (!existingTask) {
      throw new AppError("Tarefa não encontrada.", 404);
    }

    if (!access.permissions.tasksManage) {
      if (existingTask.assignedToId !== userId) {
        throw new AppError("Você só pode movimentar tarefas atribuídas a você.", 403);
      }
      if (data.status === "concluido") {
        throw new AppError("Apenas quem gerencia tarefas pode marcá-las como concluídas.", 403);
      }
      if (data.status === "a_fazer") {
        throw new AppError("Seu cargo não pode mover tarefas para A fazer.", 403);
      }
    }

    const updatedTask = await prisma.kanbanTask.update({
      where: { id: taskId },
      data: {
        status: data.status,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        event: eventInclude(access),
      },
    });

    await prisma.taskHistory.create({
      data: {
        taskId,
        actorUserId: userId,
        action: "status_changed",
        previousStatus: existingTask.status,
        newStatus: data.status,
      },
    });

    // Se mudou o status para concluído, avisa os gestores da organização
    if (data.status === "concluido" && existingTask.status !== "concluido") {
      this.notifyAdminsTaskCompleted(ongId, updatedTask, userId);
    }

    return updatedTask;
  }

  async deleteTask(userId: string, ongId: string, taskId: string) {
    const access = await getOngAccess(userId, ongId);
    requireTasksManage(access, "Seu cargo não pode excluir tarefas.");

    const existingTask = await prisma.kanbanTask.findFirst({
      where: { id: taskId, ongId },
    });

    if (!existingTask) {
      throw new AppError("Tarefa não encontrada.", 404);
    }

    await prisma.kanbanTask.delete({
      where: { id: taskId },
    });

    return { message: "Tarefa excluída com sucesso" };
  }
}
