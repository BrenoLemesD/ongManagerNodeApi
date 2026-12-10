/**
 * Ajusta dados existentes para os perfis e categorias novos. Idempotente.
 *
 * 1. Cargo "admin" da organização passa a se chamar "gestor".
 * 2. Toda organização recebe as categorias padrão de receita e despesa.
 * 3. Lançamentos antigos (categoria em texto livre) viram categorias cadastradas
 *    e passam a apontar para elas.
 *
 * Uso: npm run db:migrate-data
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createDefaultCategories } from "../services/financialCategory.service.js";

const prisma = new PrismaClient();

/** Nomes bonitos para as categorias antigas, que eram gravadas como slug. */
const PRETTY: Record<string, string> = {
  doacao: "Doação",
  convenio: "Convênio",
  edital: "Edital",
  evento: "Evento",
  aluguel: "Aluguel",
  salario: "Salário",
  insumos: "Insumos",
  manutencao: "Manutenção",
  transporte: "Transporte",
  outro: "Outro",
  outros: "Outro",
};

function prettyName(raw: string) {
  const key = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (PRETTY[key]) return PRETTY[key];
  const clean = raw.trim().replace(/\s+/g, " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

async function main() {
  const roles = await prisma.userOng.updateMany({ where: { role: "admin" }, data: { role: "gestor" } });
  console.log(`Cargos "admin" -> "gestor": ${roles.count}`);

  const ongs = await prisma.ong.findMany({ select: { id: true, name: true } });
  for (const ong of ongs) {
    await createDefaultCategories(prisma, ong.id);

    const pending = await prisma.financial.findMany({
      where: { ongId: ong.id, categoryId: null },
      select: { id: true, type: true, category: true },
    });

    let linked = 0;
    for (const f of pending) {
      const name = prettyName(f.category || "Outro");
      const existing = await prisma.financialCategory.findFirst({
        where: { ongId: ong.id, type: f.type, name: { equals: name, mode: "insensitive" } },
      });
      const category =
        existing ?? (await prisma.financialCategory.create({ data: { ongId: ong.id, type: f.type, name } }));
      await prisma.financial.update({
        where: { id: f.id },
        data: { categoryId: category.id, category: category.name },
      });
      linked++;
    }
    console.log(`${ong.name}: ${linked} lançamento(s) vinculados a categorias`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
