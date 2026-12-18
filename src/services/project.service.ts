import { prisma } from "../config/prisma.js";
import { AppError } from "../middlewares/error.middleware.js";
import { CreateProjectInput, UpdateProjectInput } from "../interfaces/financial.interface.js";
import { getOngAccess, requireFinance } from "./access.service.js";

/** Confere que o projeto é da organização e não está arquivado (para receber lançamento). */
export async function resolveProject(ongId: string, projectId: string) {
  const project = await prisma.project.findFirst({ where: { id: projectId, ongId } });
  if (!project) throw new AppError("Projeto não encontrado nesta organização.", 404);
  if (!project.active) throw new AppError(`O projeto "${project.name}" está arquivado.`, 400);
  return project;
}

const normalize = (name: string) => name.trim().replace(/\s+/g, " ");

async function ensureNameIsFree(ongId: string, name: string, ignoreId?: string) {
  const clash = await prisma.project.findFirst({
    where: { ongId, name: { equals: name, mode: "insensitive" }, NOT: { id: ignoreId ?? "" } },
  });
  if (clash) {
    throw new AppError(`Já existe o projeto "${clash.name}"${clash.active ? "" : " (arquivado)"}.`, 409);
  }
}

/** Projetos que separam os lançamentos do financeiro. Seguem a permissão do financeiro. */
export class ProjectService {
  async list(userId: string, ongId: string) {
    requireFinance(await getOngAccess(userId, ongId), "view");

    const projects = await prisma.project.findMany({
      where: { ongId },
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { _count: { select: { transactions: true } } },
    });

    return projects.map(({ _count, ...p }) => ({ ...p, usage: _count.transactions }));
  }

  async create(userId: string, ongId: string, data: CreateProjectInput) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const name = normalize(data.name);
    await ensureNameIsFree(ongId, name);
    return prisma.project.create({ data: { ongId, name } });
  }

  async update(userId: string, ongId: string, projectId: string, data: UpdateProjectInput) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const project = await prisma.project.findFirst({ where: { id: projectId, ongId } });
    if (!project) throw new AppError("Projeto não encontrado.", 404);

    const name = data.name !== undefined ? normalize(data.name) : project.name;
    if (name !== project.name) await ensureNameIsFree(ongId, name, projectId);

    return prisma.project.update({
      where: { id: projectId },
      data: { name, active: data.active ?? project.active },
    });
  }

  async remove(userId: string, ongId: string, projectId: string) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const project = await prisma.project.findFirst({
      where: { id: projectId, ongId },
      include: { _count: { select: { transactions: true } } },
    });
    if (!project) throw new AppError("Projeto não encontrado.", 404);

    if (project._count.transactions > 0) {
      throw new AppError(
        `O projeto "${project.name}" tem ${project._count.transactions} lançamento(s) e não pode ser excluído. Arquive o projeto.`,
        409,
      );
    }

    await prisma.project.delete({ where: { id: projectId } });
    return { message: "Projeto excluído." };
  }
}
