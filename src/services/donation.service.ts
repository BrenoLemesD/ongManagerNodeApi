import { Prisma, type Donation } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { AppError } from "../middlewares/error.middleware.js";
import {
  DonationInput,
  DonationSummaryQuery,
  ListDonationsQuery,
  UpdateDonationStatusInput,
} from "../interfaces/donation.interface.js";
import { dateRangeWhere } from "../interfaces/validators.js";
import { getOngAccess, requireDonations, requireFinance, requireMembership } from "./access.service.js";
import { resolveBankAccount } from "./bankAccount.service.js";
import { resolveDonor } from "./donor.service.js";

const DONATION_CATEGORY = "Doação";

/**
 * Código curto da doação, mostrado na tabela de doações e na descrição do lançamento,
 * para achar uma a partir da outra. São os 6 últimos caracteres do cuid (a parte aleatória).
 * O front calcula igual (src/components/donations/format.ts).
 */
export const donationRef = (id: string) => id.slice(-6).toUpperCase();

/** Sem observações no lançamento e sem nome do doador: quem vê só o financeiro não recebe dado pessoal. */
const METHOD_LABELS: Record<string, string> = {
  pix: "PIX",
  dinheiro: "dinheiro",
  transferencia: "transferência",
  cartao: "cartão",
  boleto: "boleto",
  outro: "outra forma",
};

const include = {
  donor: { select: { id: true, name: true, type: true } },
  event: { select: { id: true, title: true } },
  account: { select: { id: true, name: true } },
} satisfies Prisma.DonationInclude;

/** Evento e conta informados precisam ser da organização. Doação pode ser de evento já encerrado. */
async function checkLinks(ongId: string, data: DonationInput) {
  if (data.donorId) await resolveDonor(ongId, data.donorId);
  if (data.accountId) await resolveBankAccount(ongId, data.accountId);
  if (data.eventId) {
    const event = await prisma.event.findFirst({ where: { id: data.eventId, ongId }, select: { id: true } });
    if (!event) throw new AppError("Evento não encontrado nesta organização.", 404);
  }
}

/** Categoria "Doação" da organização; recriada se alguém a excluiu ou renomeou. */
async function donationCategory(tx: Prisma.TransactionClient, ongId: string) {
  const where: Prisma.FinancialCategoryWhereInput = {
    ongId,
    type: "receita",
    name: { equals: DONATION_CATEGORY, mode: "insensitive" },
  };
  const existing = await tx.financialCategory.findFirst({ where });
  if (existing) return existing;

  await tx.financialCategory.createMany({
    data: [{ ongId, type: "receita", name: DONATION_CATEGORY }],
    skipDuplicates: true,
  });
  return tx.financialCategory.findFirstOrThrow({ where });
}

/** Cria a receita no financeiro e a liga à doação aprovada. */
async function postToFinancial(tx: Prisma.TransactionClient, donation: Donation, membershipId: string) {
  const category = await donationCategory(tx, donation.ongId);
  const event = donation.eventId
    ? await tx.event.findUnique({ where: { id: donation.eventId }, select: { title: true } })
    : null;
  // Ex.: "Doação #A3F9C2 via PIX · Evento: Bazar de Natal" (limite de 200 da descrição)
  const description = [
    `Doação #${donationRef(donation.id)} via ${METHOD_LABELS[donation.method] ?? donation.method}`,
    event && `Evento: ${event.title}`,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 200);
  const transaction = await tx.financial.create({
    data: {
      ongId: donation.ongId,
      type: "receita",
      amount: donation.amount,
      description,
      category: category.name,
      categoryId: category.id,
      accountId: donation.accountId,
      date: donation.date,
      status: "confirmado",
      createdById: membershipId,
    },
  });
  return tx.donation.update({
    where: { id: donation.id },
    data: { financialId: transaction.id },
    include,
  });
}

async function findDonation(ongId: string, donationId: string) {
  const donation = await prisma.donation.findFirst({ where: { id: donationId, ongId } });
  if (!donation) throw new AppError("Doação não encontrada.", 404);
  return donation;
}

/** Início do mês (UTC). As datas são gravadas ao meio-dia, então o fuso não muda o mês. */
const monthStart = (offset: number) => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1));
};

export class DonationService {
  async list(userId: string, ongId: string, query: ListDonationsQuery) {
    requireDonations(await getOngAccess(userId, ongId), "view");

    const where: Prisma.DonationWhereInput = {
      ongId,
      status: query.status,
      method: query.method,
      donorId: query.donorId,
      eventId: query.eventId,
      // Busca pelo nome do doador ou pelo código da doação (#A3F9C2, com ou sem #)
      ...(query.search && {
        OR: [
          { donor: { name: { contains: query.search, mode: "insensitive" } } },
          { id: { endsWith: query.search.replace(/^#/, "").toLowerCase() } },
        ],
      }),
      date: dateRangeWhere(query),
    };

    const [total, data] = await Promise.all([
      prisma.donation.count({ where }),
      prisma.donation.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        include,
      }),
    ]);

    return { data, pagination: { total, skip: query.skip, take: query.take } };
  }

  /**
   * Resumo do período escolhido (sem período: mês atual). A comparação é com o período
   * anterior de mesmo tamanho; se faltar uma das pontas, não há com o que comparar.
   */
  async getSummary(userId: string, ongId: string, query: DonationSummaryQuery) {
    requireDonations(await getOngAccess(userId, ongId), "view");

    const hasPeriod = Boolean(query.startDate || query.endDate);
    const start = hasPeriod ? (query.startDate ? new Date(query.startDate) : null) : monthStart(0);
    const end = hasPeriod ? (query.endDate ? new Date(query.endDate) : null) : new Date(monthStart(1).getTime() - 1);
    const previousRange =
      start && end ? { gte: new Date(2 * start.getTime() - end.getTime() - 1), lt: start } : null;

    const inPeriod: Prisma.DonationWhereInput = {
      ongId,
      status: "aprovada",
      date: { ...(start && { gte: start }), ...(end && { lte: end }) },
    };

    const [current, previous, donors, methods, pendingCount] = await Promise.all([
      prisma.donation.aggregate({ where: inPeriod, _sum: { amount: true }, _count: { _all: true } }),
      previousRange
        ? prisma.donation.aggregate({
            where: { ongId, status: "aprovada", date: previousRange },
            _sum: { amount: true },
          })
        : null,
      prisma.donation.groupBy({ by: ["donorId"], where: { ...inPeriod, donorId: { not: null } } }),
      prisma.donation.groupBy({ by: ["method"], where: inPeriod, _sum: { amount: true } }),
      prisma.donation.count({ where: { ongId, status: "pendente" } }),
    ]);

    return {
      total: Number(current._sum.amount ?? 0),
      count: current._count._all,
      previousTotal: previous ? Number(previous._sum.amount ?? 0) : null,
      donors: donors.length,
      pendingCount,
      methods: methods
        .map((m) => ({ method: m.method, total: Number(m._sum.amount ?? 0) }))
        .sort((a, b) => b.total - a.total),
    };
  }

  /** Quem gerencia o financeiro registra já aprovada; os demais entram na fila de aprovação. */
  async create(userId: string, ongId: string, data: DonationInput) {
    const access = await getOngAccess(userId, ongId);
    requireDonations(access, "manage");
    const membershipId = requireMembership(access);
    await checkLinks(ongId, data);
    const approved = access.permissions.finance === "manage";

    return prisma.$transaction(async (tx) => {
      const donation = await tx.donation.create({
        data: {
          ongId,
          ...data,
          date: new Date(data.date),
          createdById: membershipId,
          ...(approved && { status: "aprovada", reviewedById: membershipId, reviewedAt: new Date() }),
        },
        include,
      });
      return approved ? postToFinancial(tx, donation, membershipId) : donation;
    });
  }

  async update(userId: string, ongId: string, donationId: string, data: DonationInput) {
    requireDonations(await getOngAccess(userId, ongId), "manage");
    await findDonation(ongId, donationId);
    await checkLinks(ongId, data);

    // O status entra no filtro: se alguém aprovou no meio do caminho, nada é alterado
    const { count } = await prisma.donation.updateMany({
      where: { id: donationId, ongId, status: "pendente" },
      data: { ...data, date: new Date(data.date) },
    });
    if (count === 0) throw new AppError("Só doações pendentes podem ser editadas.", 409);

    return prisma.donation.findUniqueOrThrow({ where: { id: donationId }, include });
  }

  /** pendente → aprovada (entra no saldo) ou recusada; aprovada → recusada (estorno, sai do saldo). */
  async updateStatus(userId: string, ongId: string, donationId: string, { status }: UpdateDonationStatusInput) {
    const access = await getOngAccess(userId, ongId);
    requireDonations(access, "view");
    requireFinance(access, "manage");
    const membershipId = requireMembership(access);
    const donation = await findDonation(ongId, donationId);

    const allowedFrom = status === "aprovada" ? ["pendente"] : ["pendente", "aprovada"];
    if (!allowedFrom.includes(donation.status)) {
      throw new AppError(`Uma doação ${donation.status} não pode passar para ${status}.`, 409);
    }

    return prisma.$transaction(async (tx) => {
      // Trava contra dois cliques simultâneos: só um deles encontra o status antigo
      const { count } = await tx.donation.updateMany({
        where: { id: donationId, status: donation.status },
        data: { status, reviewedById: membershipId, reviewedAt: new Date(), financialId: null },
      });
      if (count === 0) throw new AppError("Esta doação acabou de ser alterada. Atualize a página.", 409);

      if (donation.financialId) await tx.financial.delete({ where: { id: donation.financialId } });

      const updated = await tx.donation.findUniqueOrThrow({ where: { id: donationId }, include });
      return status === "aprovada" ? postToFinancial(tx, updated, membershipId) : updated;
    });
  }

  async remove(userId: string, ongId: string, donationId: string) {
    requireDonations(await getOngAccess(userId, ongId), "manage");
    await findDonation(ongId, donationId);

    const { count } = await prisma.donation.deleteMany({
      where: { id: donationId, ongId, status: { in: ["pendente", "recusada"] } },
    });
    if (count === 0) throw new AppError("Doação aprovada não pode ser excluída. Estorne antes.", 409);

    return { message: "Doação excluída." };
  }
}
