import PDFDocument from "pdfkit";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { GENERAL_PROJECT, CreateFinancialInput, UpdateFinancialInput, ListFinancialQuery, SummaryFinancialQuery } from "../interfaces/financial.interface.js";
import { AppError } from "../middlewares/error.middleware.js";
import { getOngAccess, requireFinance, requireMembership } from "./access.service.js";
import { resolveCategory } from "./financialCategory.service.js";
import { resolveProject } from "./project.service.js";

/** Sem filtro: todos. "geral": só os sem projeto. Outro valor: o projeto com esse id. */
function projectFilter(projectId?: string): Prisma.FinancialWhereInput {
  if (!projectId) return {};
  return { projectId: projectId === GENERAL_PROJECT ? null : projectId };
}

/**
 * Célula de CSV segura para abrir no Excel.
 *
 * Texto que começa com = + - @ (ou tab/CR) é lido como fórmula: uma descrição como
 * =HYPERLINK(...) virava link ou comando na planilha de quem exportou. O apóstrofo
 * na frente faz o Excel tratar como texto. Aspas e vírgulas ficam entre aspas.
 */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export class FinancialService {
  async createTransaction(userId: string, ongId: string, data: CreateFinancialInput) {
    const access = await getOngAccess(userId, ongId);
    requireFinance(access, "manage");
    const membershipId = requireMembership(access);
    const category = await resolveCategory(ongId, data.categoryId, data.type);
    const project = data.projectId ? await resolveProject(ongId, data.projectId) : null;

    const transaction = await prisma.financial.create({
      data: {
        ongId,
        type: data.type,
        amount: data.amount,
        description: data.description,
        category: category.name,
        categoryId: category.id,
        projectId: project?.id ?? null,
        date: new Date(data.date),
        status: data.status,
        notes: data.notes,
        createdById: membershipId,
      },
      include: {
        project: { select: { id: true, name: true } },
        createdBy: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    return transaction;
  }

  async listTransactions(userId: string, ongId: string, query: ListFinancialQuery) {
    requireFinance(await getOngAccess(userId, ongId), "view");

    const where: Prisma.FinancialWhereInput = { ongId, ...projectFilter(query.projectId) };

    if (query.type) {
      where.type = query.type;
    }

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.startDate || query.endDate) {
      where.date = {
        ...(query.startDate && { gte: new Date(query.startDate) }),
        ...(query.endDate && { lte: new Date(query.endDate) }),
      };
    }

    const [total, data] = await Promise.all([
      prisma.financial.count({ where }),
      prisma.financial.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: {
          [query.orderBy || "date"]: query.orderDir || "desc",
        },
        include: {
          project: { select: { id: true, name: true } },
          createdBy: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
      }),
    ]);

    return {
      data,
      pagination: {
        total,
        skip: query.skip,
        take: query.take,
      },
    };
  }

  async getSummary(userId: string, ongId: string, query: SummaryFinancialQuery) {
    requireFinance(await getOngAccess(userId, ongId), "view");

    const where: Prisma.FinancialWhereInput = { ongId, ...projectFilter(query.projectId) };

    if (query.startDate || query.endDate) {
      where.date = {
        ...(query.startDate && { gte: new Date(query.startDate) }),
        ...(query.endDate && { lte: new Date(query.endDate) }),
      };
    }

    const transactions = await prisma.financial.findMany({
      where,
      select: {
        type: true,
        amount: true,
        status: true,
      },
    });

    let totalReceitas = 0;
    let receitaCount = 0;
    let totalDespesas = 0;
    let despesaCount = 0;

    for (const t of transactions) {
      // Saldo e totais consideram apenas lançamentos confirmados
      if (t.status !== "confirmado") continue;
      const val = Number(t.amount);
      if (t.type === "receita") {
        totalReceitas += val;
        receitaCount++;
      } else if (t.type === "despesa") {
        totalDespesas += val;
        despesaCount++;
      }
    }

    const balance = totalReceitas - totalDespesas;

    return {
      totalReceitas,
      receitaCount,
      totalDespesas,
      despesaCount,
      balance,
    };
  }

  async updateTransaction(userId: string, ongId: string, id: string, data: UpdateFinancialInput) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const existing = await prisma.financial.findFirst({
      where: { id, ongId },
    });

    if (!existing) {
      throw new AppError("Lançamento financeiro não encontrado.", 404);
    }

    // Mudou o tipo ou a categoria: a categoria precisa existir e ser do tipo final
    const finalType = data.type ?? existing.type;
    let category: { id: string; name: string } | null = null;
    if (data.categoryId !== undefined || (data.type !== undefined && data.type !== existing.type)) {
      const categoryId = data.categoryId ?? existing.categoryId;
      if (!categoryId) throw new AppError("Escolha uma categoria para o lançamento.", 400);
      category = await resolveCategory(ongId, categoryId, finalType);
    }

    // Só confere quando o projeto muda: lançamento de projeto arquivado segue editável
    let projectId = existing.projectId;
    if (data.projectId !== undefined && data.projectId !== existing.projectId) {
      projectId = data.projectId ? (await resolveProject(ongId, data.projectId)).id : null;
    }

    const updated = await prisma.financial.update({
      where: { id },
      data: {
        type: data.type !== undefined ? data.type : existing.type,
        amount: data.amount !== undefined ? data.amount : existing.amount,
        description: data.description !== undefined ? data.description : existing.description,
        category: category ? category.name : existing.category,
        categoryId: category ? category.id : existing.categoryId,
        projectId,
        date: data.date !== undefined ? new Date(data.date) : existing.date,
        status: data.status !== undefined ? data.status : existing.status,
        notes: data.notes !== undefined ? data.notes : existing.notes,
      },
      include: {
        project: { select: { id: true, name: true } },
        createdBy: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    return updated;
  }

  async deleteTransaction(userId: string, ongId: string, id: string) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const existing = await prisma.financial.findFirst({
      where: { id, ongId },
    });

    if (!existing) {
      throw new AppError("Lançamento financeiro não encontrado.", 404);
    }

    await prisma.financial.delete({
      where: { id },
    });

    return { message: "Lançamento excluído com sucesso" };
  }

  async exportTransactions(userId: string, ongId: string, query: ListFinancialQuery, format: "csv" | "pdf" = "csv") {
    requireFinance(await getOngAccess(userId, ongId), "view");

    const where: Prisma.FinancialWhereInput = { ongId, ...projectFilter(query.projectId) };

    if (query.type) where.type = query.type;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.status) where.status = query.status;

    if (query.startDate || query.endDate) {
      where.date = {
        ...(query.startDate && { gte: new Date(query.startDate) }),
        ...(query.endDate && { lte: new Date(query.endDate) }),
      };
    }

    const transactions = await prisma.financial.findMany({
      where,
      orderBy: { date: "desc" },
      include: { project: { select: { name: true } } },
    });

    if (format === "csv") {
      const headers = ["ID", "Data", "Tipo", "Valor", "Descrição", "Categoria", "Status", "Projeto"];
      const rows = transactions.map((t) => [
        t.id,
        t.date.toISOString().split("T")[0],
        t.type,
        Number(t.amount).toFixed(2),
        t.description,
        t.category,
        t.status,
        t.project?.name ?? "Geral",
      ]);

      const csvString = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
      return {
        buffer: Buffer.from(csvString, "utf-8"),
        contentType: "text/csv; charset=utf-8",
        filename: `relatorio_financeiro_${ongId}_${Date.now()}.csv`,
      };
    } else {
      return new Promise<{ buffer: Buffer; contentType: string; filename: string }>((resolve, reject) => {
        const doc = new PDFDocument({ margin: 30 });
        const buffers: Buffer[] = [];

        doc.on("data", (chunk: Buffer) => buffers.push(chunk));
        doc.on("end", () => {
          const pdfBuffer = Buffer.concat(buffers);
          resolve({
            buffer: pdfBuffer,
            contentType: "application/pdf",
            filename: `relatorio_financeiro_${ongId}_${Date.now()}.pdf`,
          });
        });
        doc.on("error", reject);

        doc.fontSize(18).text("Relatório Financeiro - SocialElo", { align: "center" });
        doc.moveDown();

        doc.fontSize(12).text(`Total de Lançamentos: ${transactions.length}`);
        doc.moveDown();

        transactions.forEach((t, i) => {
          doc.fontSize(10).text(`${i + 1}. [${t.date.toISOString().split("T")[0]}] ${t.type.toUpperCase()} - R$ ${Number(t.amount).toFixed(2)} | ${t.description} (${t.category}) - Projeto: ${t.project?.name ?? "Geral"} - Status: ${t.status}`);
        });

        doc.end();
      });
    }
  }
}
