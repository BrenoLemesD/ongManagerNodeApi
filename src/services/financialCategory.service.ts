import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { AppError } from "../middlewares/error.middleware.js";
import { CreateCategoryInput, UpdateCategoryInput } from "../interfaces/financial.interface.js";
import { getOngAccess, requireFinance } from "./access.service.js";

type Db = Prisma.TransactionClient | typeof prisma;

/** Categorias criadas junto com toda organização nova. */
export const DEFAULT_CATEGORIES: Record<"receita" | "despesa", string[]> = {
  receita: ["Doação", "Convênio", "Edital", "Evento", "Outro"],
  despesa: ["Aluguel", "Salário", "Insumos", "Manutenção", "Transporte", "Evento", "Outro"],
};

export async function createDefaultCategories(db: Db, ongId: string) {
  await db.financialCategory.createMany({
    data: (["receita", "despesa"] as const).flatMap((type) =>
      DEFAULT_CATEGORIES[type].map((name) => ({ ongId, type, name })),
    ),
    skipDuplicates: true,
  });
}

/** Confere que a categoria existe na organização e é do tipo do lançamento. */
export async function resolveCategory(ongId: string, categoryId: string, type: string) {
  const category = await prisma.financialCategory.findFirst({ where: { id: categoryId, ongId } });
  if (!category) throw new AppError("Categoria não encontrada nesta organização.", 404);
  if (category.type !== type) {
    throw new AppError(
      `A categoria "${category.name}" é de ${category.type === "receita" ? "receitas" : "despesas"}.`,
      400,
    );
  }
  return category;
}

const normalize = (name: string) => name.trim().replace(/\s+/g, " ");

export class FinancialCategoryService {
  async list(userId: string, ongId: string) {
    const access = await getOngAccess(userId, ongId);
    requireFinance(access, "view");

    const categories = await prisma.financialCategory.findMany({
      where: { ongId },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      include: { _count: { select: { transactions: true } } },
    });

    return categories.map(({ _count, ...c }) => ({ ...c, usage: _count.transactions }));
  }

  async create(userId: string, ongId: string, data: CreateCategoryInput) {
    const access = await getOngAccess(userId, ongId);
    requireFinance(access, "manage");

    const name = normalize(data.name);
    const exists = await prisma.financialCategory.findFirst({
      where: { ongId, type: data.type, name: { equals: name, mode: "insensitive" } },
    });
    if (exists) throw new AppError(`Já existe a categoria "${exists.name}".`, 409);

    return prisma.financialCategory.create({ data: { ongId, type: data.type, name } });
  }

  async update(userId: string, ongId: string, categoryId: string, data: UpdateCategoryInput) {
    const access = await getOngAccess(userId, ongId);
    requireFinance(access, "manage");

    const category = await prisma.financialCategory.findFirst({ where: { id: categoryId, ongId } });
    if (!category) throw new AppError("Categoria não encontrada.", 404);

    const name = normalize(data.name);
    const clash = await prisma.financialCategory.findFirst({
      where: { ongId, type: category.type, name: { equals: name, mode: "insensitive" }, NOT: { id: categoryId } },
    });
    if (clash) throw new AppError(`Já existe a categoria "${clash.name}".`, 409);

    // O nome também fica copiado nos lançamentos (relatórios e gráficos): atualiza junto
    const [updated] = await prisma.$transaction([
      prisma.financialCategory.update({ where: { id: categoryId }, data: { name } }),
      prisma.financial.updateMany({ where: { categoryId }, data: { category: name } }),
    ]);
    return updated;
  }

  async remove(userId: string, ongId: string, categoryId: string) {
    const access = await getOngAccess(userId, ongId);
    requireFinance(access, "manage");

    const category = await prisma.financialCategory.findFirst({
      where: { id: categoryId, ongId },
      include: { _count: { select: { transactions: true } } },
    });
    if (!category) throw new AppError("Categoria não encontrada.", 404);

    if (category._count.transactions > 0) {
      throw new AppError(
        `A categoria "${category.name}" está em ${category._count.transactions} lançamento(s). Mude esses lançamentos de categoria antes de excluir.`,
        409,
      );
    }

    await prisma.financialCategory.delete({ where: { id: categoryId } });
    return { message: "Categoria excluída." };
  }
}
