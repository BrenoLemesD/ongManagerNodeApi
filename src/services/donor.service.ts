import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { AppError } from "../middlewares/error.middleware.js";
import { DonorInput, ListDonorsQuery } from "../interfaces/donation.interface.js";
import { getOngAccess, requireDonations } from "./access.service.js";

export const ANONYMIZED_DONOR_NAME = "Doador anonimizado";

/** Doador que ainda existe e pode ser editado ou receber doações, sempre dentro da organização. */
export async function resolveDonor(ongId: string, donorId: string) {
  const donor = await prisma.donor.findFirst({ where: { id: donorId, ongId, anonymizedAt: null } });
  if (!donor) throw new AppError("Doador não encontrado nesta organização.", 404);
  return donor;
}

async function ensureDocumentIsFree(ongId: string, document: string | null, ignoreId?: string) {
  if (!document) return;
  const clash = await prisma.donor.findFirst({
    where: { ongId, document, NOT: { id: ignoreId ?? "" } },
    select: { name: true },
  });
  if (clash) throw new AppError(`Já existe um doador com este CPF/CNPJ: ${clash.name}.`, 409);
}

export class DonorService {
  async list(userId: string, ongId: string, query: ListDonorsQuery) {
    requireDonations(await getOngAccess(userId, ongId), "view");

    const where: Prisma.DonorWhereInput = {
      ongId,
      anonymizedAt: null,
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: "insensitive" } },
          { email: { contains: query.search, mode: "insensitive" } },
        ],
      }),
      // O documento é gravado só com dígitos, então a busca parcial funciona com ou sem máscara
      ...(query.document && { document: { contains: query.document } }),
    };

    const [total, donors] = await Promise.all([
      prisma.donor.count({ where }),
      prisma.donor.findMany({ where, orderBy: { name: "asc" }, skip: query.skip, take: query.take }),
    ]);

    // Uma consulta só para os totais da página inteira (evita uma por doador)
    const totals = await prisma.donation.groupBy({
      by: ["donorId"],
      where: { ongId, status: "aprovada", donorId: { in: donors.map((d) => d.id) } },
      _sum: { amount: true },
      _count: { _all: true },
      _max: { date: true },
    });
    const byDonor = new Map(totals.map((t) => [t.donorId, t]));

    return {
      data: donors.map((donor) => {
        const t = byDonor.get(donor.id);
        return {
          ...donor,
          totalDonated: Number(t?._sum.amount ?? 0),
          donationsCount: t?._count._all ?? 0,
          lastDonationAt: t?._max.date ?? null,
        };
      }),
      pagination: { total, skip: query.skip, take: query.take },
    };
  }

  async create(userId: string, ongId: string, data: DonorInput) {
    requireDonations(await getOngAccess(userId, ongId), "manage");
    await ensureDocumentIsFree(ongId, data.document);
    return prisma.donor.create({ data: { ongId, ...data } });
  }

  async update(userId: string, ongId: string, donorId: string, data: DonorInput) {
    requireDonations(await getOngAccess(userId, ongId), "manage");
    await resolveDonor(ongId, donorId);
    await ensureDocumentIsFree(ongId, data.document, donorId);
    return prisma.donor.update({ where: { id: donorId }, data });
  }

  /**
   * LGPD (direito de exclusão): sem doações o cadastro é apagado. Com doações, o valor
   * precisa continuar na contabilidade, então só os dados pessoais são apagados.
   */
  async remove(userId: string, ongId: string, donorId: string) {
    requireDonations(await getOngAccess(userId, ongId), "manage");
    await resolveDonor(ongId, donorId);

    const donations = await prisma.donation.count({ where: { donorId } });
    if (donations === 0) {
      await prisma.donor.delete({ where: { id: donorId } });
      return { message: "Doador excluído." };
    }

    await prisma.$transaction([
      prisma.donor.update({
        where: { id: donorId },
        data: {
          name: ANONYMIZED_DONOR_NAME,
          document: null,
          email: null,
          phone: null,
          notes: null,
          anonymizedAt: new Date(),
        },
      }),
      // Observações das doações também podem citar a pessoa
      prisma.donation.updateMany({ where: { donorId }, data: { notes: null } }),
    ]);
    return { message: "Dados pessoais do doador apagados. As doações continuam no histórico." };
  }
}
