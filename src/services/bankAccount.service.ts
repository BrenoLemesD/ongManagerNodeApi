import { prisma } from "../config/prisma.js";
import { AppError } from "../middlewares/error.middleware.js";
import { BankAccountInput } from "../interfaces/financial.interface.js";
import { getOngAccess, requireFinance } from "./access.service.js";

/** Confere que a conta é da organização e está ativa (para receber lançamento ou doação). */
export async function resolveBankAccount(ongId: string, accountId: string) {
  const account = await prisma.bankAccount.findFirst({ where: { id: accountId, ongId } });
  if (!account) throw new AppError("Conta não encontrada nesta organização.", 404);
  if (!account.active) throw new AppError(`A conta "${account.name}" está arquivada.`, 400);
  return account;
}

const normalize = (name: string) => name.trim().replace(/\s+/g, " ");

async function ensureNameIsFree(ongId: string, name: string, ignoreId?: string) {
  const clash = await prisma.bankAccount.findFirst({
    where: { ongId, name: { equals: name, mode: "insensitive" }, NOT: { id: ignoreId ?? "" } },
  });
  if (clash) {
    throw new AppError(`Já existe a conta "${clash.name}"${clash.active ? "" : " (arquivada)"}.`, 409);
  }
}

/** Contas bancárias e caixas. Seguem a permissão do financeiro. */
export class BankAccountService {
  /** Contas com o saldo atual: saldo inicial + receitas confirmadas - despesas confirmadas. */
  async list(userId: string, ongId: string) {
    requireFinance(await getOngAccess(userId, ongId), "view");

    const [accounts, totals] = await Promise.all([
      prisma.bankAccount.findMany({
        where: { ongId },
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: { _count: { select: { transactions: true, donations: true } } },
      }),
      // Uma consulta para todas as contas (evita uma por conta)
      prisma.financial.groupBy({
        by: ["accountId", "type"],
        where: { ongId, status: "confirmado", accountId: { not: null } },
        _sum: { amount: true },
      }),
    ]);

    return accounts.map(({ _count, ...account }) => {
      const movement = totals
        .filter((t) => t.accountId === account.id)
        .reduce((acc, t) => acc + (t.type === "receita" ? 1 : -1) * Number(t._sum.amount ?? 0), 0);
      return {
        ...account,
        initialBalance: Number(account.initialBalance),
        balance: Number(account.initialBalance) + movement,
        usage: _count.transactions + _count.donations,
      };
    });
  }

  async create(userId: string, ongId: string, data: BankAccountInput) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const name = normalize(data.name);
    await ensureNameIsFree(ongId, name);
    return prisma.bankAccount.create({ data: { ...data, ongId, name } });
  }

  async update(userId: string, ongId: string, accountId: string, data: BankAccountInput) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const account = await prisma.bankAccount.findFirst({ where: { id: accountId, ongId } });
    if (!account) throw new AppError("Conta não encontrada.", 404);

    const name = normalize(data.name);
    if (name !== account.name) await ensureNameIsFree(ongId, name, accountId);

    return prisma.bankAccount.update({ where: { id: accountId }, data: { ...data, name } });
  }

  /** Conta com movimentação não pode sumir (o saldo e o histórico dependem dela): arquive. */
  async remove(userId: string, ongId: string, accountId: string) {
    requireFinance(await getOngAccess(userId, ongId), "manage");

    const account = await prisma.bankAccount.findFirst({
      where: { id: accountId, ongId },
      include: { _count: { select: { transactions: true, donations: true } } },
    });
    if (!account) throw new AppError("Conta não encontrada.", 404);

    const usage = account._count.transactions + account._count.donations;
    if (usage > 0) {
      throw new AppError(
        `A conta "${account.name}" tem ${usage} lançamento(s) ou doação(ões) e não pode ser excluída. Arquive a conta.`,
        409,
      );
    }

    await prisma.bankAccount.delete({ where: { id: accountId } });
    return { message: "Conta excluída." };
  }
}
