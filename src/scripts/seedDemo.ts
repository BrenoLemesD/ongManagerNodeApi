/**
 * Seed de demonstração: cria o usuário admin@gmail.com e a ONG "Instituto Esperança Viva"
 * com dados simulando o uso do sistema durante outubro e novembro de 2026.
 *
 * Idempotente: remove a ONG demo e os usuários demo antes de recriar.
 * Não altera nenhum outro dado do banco.
 *
 * Uso: npx tsx src/scripts/seedDemo.ts
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { createDefaultCategories } from "../services/financialCategory.service.js";

const prisma = new PrismaClient();

const ONG_NAME = "Instituto Esperança Viva";
const ADMIN_EMAIL = "admin@gmail.com";
const ADMIN_PASSWORD = "Admin@123";
const MEMBER_PASSWORD = "Demo@2026";

// Gerador pseudoaleatório determinístico (mesmos dados a cada execução)
let seed = 20261011;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

/** Data em horário de Brasília (UTC-3) */
function d(day: string, time = "10:00") {
  return new Date(`${day}T${time}:00-03:00`);
}
function addHours(date: Date, h: number) {
  return new Date(date.getTime() + h * 3600 * 1000);
}

function cnpjWithDigits(base12: string) {
  const calc = (nums: string, weights: number[]) => {
    const sum = nums.split("").reduce((acc, n, i) => acc + Number(n) * weights[i], 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = calc(base12, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(base12 + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const full = base12 + d1 + d2;
  return `${full.slice(0, 2)}.${full.slice(2, 5)}.${full.slice(5, 8)}/${full.slice(8, 12)}-${full.slice(12)}`;
}

const members = [
  { key: "admin", name: "Administrador", email: ADMIN_EMAIL, phone: "(11) 98765-4321", role: "gestor", joined: "2026-09-28" },
  { key: "carla", name: "Carla Mendonça", email: "carla.mendonca@esperancaviva.org", phone: "(11) 99812-3344", role: "finance_manager", joined: "2026-10-01" },
  { key: "joao", name: "João Pedro Santos", email: "joao.santos@esperancaviva.org", phone: "(11) 97455-1020", role: "gestor", joined: "2026-10-01" },
  { key: "fernanda", name: "Fernanda Alves", email: "fernanda.alves@esperancaviva.org", phone: "(11) 96320-7781", role: "member", joined: "2026-10-03" },
  { key: "marcos", name: "Marcos Vinícius Rocha", email: "marcos.rocha@esperancaviva.org", phone: "(11) 95544-8890", role: "member", joined: "2026-10-06" },
  { key: "aline", name: "Aline Costa", email: "aline.costa@esperancaviva.org", phone: "(11) 94103-2256", role: "member", joined: "2026-10-09" },
  { key: "renato", name: "Renato Figueiredo", email: "renato.figueiredo@esperancaviva.org", phone: "(11) 93877-6512", role: "finance_manager", joined: "2026-10-14" },
  { key: "bianca", name: "Bianca Teixeira", email: "bianca.teixeira@esperancaviva.org", phone: "(11) 92650-4471", role: "member", joined: "2026-10-20" },
  { key: "diego", name: "Diego Nascimento", email: "diego.nascimento@esperancaviva.org", phone: "(11) 91234-9087", role: "member", joined: "2026-10-27" },
  { key: "sofia", name: "Sofia Ramos", email: "sofia.ramos@esperancaviva.org", phone: "(11) 98001-3365", role: "member", joined: "2026-11-04" },
] as const;

type MemberKey = (typeof members)[number]["key"];

async function cleanup() {
  const oldOngs = await prisma.ong.findMany({ where: { name: ONG_NAME }, select: { id: true } });
  const ongIds = oldOngs.map((o) => o.id);
  const emails = members.map((m) => m.email);
  const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
  const userIds = users.map((u) => u.id);

  // Tarefas/eventos referenciam User sem cascade: remove antes dos usuários
  await prisma.kanbanTask.deleteMany({ where: { OR: [{ ongId: { in: ongIds } }, { createdById: { in: userIds } }] } });
  await prisma.event.deleteMany({ where: { OR: [{ ongId: { in: ongIds } }, { createdById: { in: userIds } }] } });
  await prisma.ong.deleteMany({ where: { id: { in: ongIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function main() {
  await cleanup();

  const adminHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const memberHash = await bcrypt.hash(MEMBER_PASSWORD, 10);

  const ong = await prisma.ong.create({
    data: {
      name: ONG_NAME,
      cnpj: cnpjWithDigits("234567890001"),
      description:
        "Organização sem fins lucrativos que atende crianças e famílias em situação de vulnerabilidade na Zona Leste de São Paulo, com reforço escolar, oficinas culturais e distribuição de cestas básicas.",
      createdAt: d("2026-09-28", "09:12"),
    },
  });

  const userId = {} as Record<MemberKey, string>;
  const userOngId = {} as Record<MemberKey, string>;

  for (const m of members) {
    const createdAt = d(m.joined, "09:30");
    const user = await prisma.user.create({
      data: {
        name: m.name,
        email: m.email,
        phone: m.phone,
        password: m.key === "admin" ? adminHash : memberHash,
        // admin@gmail.com é o administrador do sistema (dono da plataforma)
        role: m.key === "admin" ? "superadmin" : "user",
        createdAt,
      },
    });
    const link = await prisma.userOng.create({
      data: { userId: user.id, ongId: ong.id, role: m.role, createdAt: addHours(createdAt, 0.2) },
    });
    userId[m.key] = user.id;
    userOngId[m.key] = link.id;
  }

  // ---------------- FINANCEIRO ----------------
  type Fin = {
    type: "receita" | "despesa";
    amount: number;
    description: string;
    category: string;
    date: string;
    by: MemberKey;
    status?: "pendente" | "confirmado";
    notes?: string;
  };

  const fin: Fin[] = [
    // Outubro
    { type: "receita", amount: 5000, description: "Saldo inicial transferido da conta antiga", category: "outro", date: "2026-10-01", by: "admin", notes: "Migração para o SocialElo" },
    { type: "despesa", amount: 1800, description: "Aluguel da sede - outubro", category: "aluguel", date: "2026-10-05", by: "carla" },
    { type: "receita", amount: 350, description: "Doação recorrente - Padaria Pão Nosso", category: "doacao", date: "2026-10-03", by: "carla" },
    { type: "despesa", amount: 186.4, description: "Conta de energia elétrica", category: "manutencao", date: "2026-10-07", by: "carla" },
    { type: "despesa", amount: 94.9, description: "Conta de água", category: "manutencao", date: "2026-10-07", by: "carla" },
    { type: "receita", amount: 1200, description: "Doações via PIX - campanha Dia das Crianças", category: "doacao", date: "2026-10-08", by: "carla" },
    { type: "despesa", amount: 642.3, description: "Brinquedos e doces - Dia das Crianças", category: "evento", date: "2026-10-09", by: "joao" },
    { type: "despesa", amount: 1240, description: "Compra de 40 cestas básicas", category: "insumos", date: "2026-10-10", by: "carla", notes: "Atacadão - NF 88213" },
    { type: "despesa", amount: 230, description: "Frete das cestas básicas", category: "transporte", date: "2026-10-10", by: "carla" },
    { type: "receita", amount: 8000, description: "Repasse Edital Municipal de Cultura 2026 - 1ª parcela", category: "edital", date: "2026-10-13", by: "renato", notes: "Processo 2026/0451" },
    { type: "despesa", amount: 389.9, description: "Material escolar - reforço", category: "insumos", date: "2026-10-14", by: "fernanda" },
    { type: "despesa", amount: 120, description: "Internet da sede", category: "manutencao", date: "2026-10-15", by: "carla" },
    { type: "receita", amount: 500, description: "Doação - Sr. Antônio Pereira", category: "doacao", date: "2026-10-16", by: "renato" },
    { type: "receita", amount: 2860, description: "Vendas do Bazar Solidário de Primavera", category: "evento", date: "2026-10-18", by: "joao" },
    { type: "despesa", amount: 310, description: "Estrutura e tendas - Bazar", category: "evento", date: "2026-10-17", by: "joao" },
    { type: "despesa", amount: 2400, description: "Ajuda de custo - educadores (outubro)", category: "salario", date: "2026-10-20", by: "renato" },
    { type: "receita", amount: 4500, description: "Convênio Secretaria de Assistência Social - outubro", category: "convenio", date: "2026-10-21", by: "renato" },
    { type: "despesa", amount: 275.5, description: "Manutenção do computador da secretaria", category: "manutencao", date: "2026-10-22", by: "carla" },
    { type: "despesa", amount: 168, description: "Combustível - entrega de cestas", category: "transporte", date: "2026-10-23", by: "marcos" },
    { type: "receita", amount: 750, description: "Doações via PIX - semana 4", category: "doacao", date: "2026-10-26", by: "carla" },
    { type: "despesa", amount: 455, description: "Materiais para oficina de artesanato", category: "insumos", date: "2026-10-27", by: "aline" },
    { type: "receita", amount: 1500, description: "Doação empresarial - Mercado Bom Preço", category: "doacao", date: "2026-10-28", by: "renato" },
    { type: "despesa", amount: 980, description: "Lanches do reforço escolar (outubro)", category: "insumos", date: "2026-10-30", by: "fernanda" },
    { type: "despesa", amount: 85, description: "Tarifas bancárias", category: "outro", date: "2026-10-31", by: "carla" },
    // Novembro (até hoje: confirmado)
    { type: "receita", amount: 350, description: "Doação recorrente - Padaria Pão Nosso", category: "doacao", date: "2026-11-03", by: "carla" },
    { type: "receita", amount: 1500, description: "Doação empresarial - Mercado Bom Preço", category: "doacao", date: "2026-11-04", by: "renato" },
    { type: "despesa", amount: 1800, description: "Aluguel da sede - novembro", category: "aluguel", date: "2026-11-05", by: "carla" },
    { type: "receita", amount: 980, description: "Doações via PIX - semana 2", category: "doacao", date: "2026-11-09", by: "carla" },
    { type: "despesa", amount: 201.7, description: "Conta de energia elétrica", category: "manutencao", date: "2026-11-06", by: "carla" },
    { type: "despesa", amount: 98.3, description: "Conta de água", category: "manutencao", date: "2026-11-06", by: "carla" },
    { type: "receita", amount: 1350, description: "Doações via PIX - campanha Natal Solidário", category: "doacao", date: "2026-11-06", by: "renato" },
    { type: "despesa", amount: 1302, description: "Compra de 42 cestas básicas", category: "insumos", date: "2026-11-09", by: "carla", notes: "Atacadão - NF 90417" },
    { type: "despesa", amount: 230, description: "Frete das cestas básicas", category: "transporte", date: "2026-11-09", by: "carla" },
    { type: "receita", amount: 800, description: "Venda antecipada de convites - Jantar Beneficente", category: "evento", date: "2026-11-10", by: "joao" },
    { type: "despesa", amount: 120, description: "Internet da sede", category: "manutencao", date: "2026-11-10", by: "carla" },
    { type: "receita", amount: 600, description: "Doação - Dra. Helena Marques", category: "doacao", date: "2026-11-11", by: "renato" },
    // Novembro (futuro: pendente)
    { type: "receita", amount: 8000, description: "Repasse Edital Municipal de Cultura 2026 - 2ª parcela", category: "edital", date: "2026-11-16", by: "renato", status: "pendente", notes: "Previsto após prestação de contas parcial" },
    { type: "despesa", amount: 2400, description: "Ajuda de custo - educadores (novembro)", category: "salario", date: "2026-11-20", by: "renato", status: "pendente" },
    { type: "receita", amount: 4500, description: "Convênio Secretaria de Assistência Social - novembro", category: "convenio", date: "2026-11-21", by: "renato", status: "pendente" },
    { type: "despesa", amount: 1650, description: "Buffet - Jantar Beneficente", category: "evento", date: "2026-11-21", by: "joao", status: "pendente", notes: "Sinal de 30% já negociado" },
    { type: "receita", amount: 3200, description: "Vendas de convites - Jantar Beneficente (previsão)", category: "evento", date: "2026-11-22", by: "joao", status: "pendente" },
    { type: "despesa", amount: 2150, description: "Brinquedos - Natal Solidário", category: "insumos", date: "2026-11-25", by: "aline", status: "pendente" },
    { type: "despesa", amount: 540, description: "Camisetas - Corrida Solidária 5K", category: "evento", date: "2026-11-26", by: "joao", status: "pendente" },
    { type: "receita", amount: 1900, description: "Inscrições - Corrida Solidária 5K (previsão)", category: "evento", date: "2026-11-29", by: "joao", status: "pendente" },
    { type: "despesa", amount: 85, description: "Tarifas bancárias", category: "outro", date: "2026-11-30", by: "carla", status: "pendente" },
  ];

  // Categorias: as padrão + as usadas nos lançamentos de demonstração
  await createDefaultCategories(prisma, ong.id);
  const CATEGORY_NAMES: Record<string, string> = {
    doacao: "Doação", convenio: "Convênio", edital: "Edital", evento: "Evento", aluguel: "Aluguel",
    salario: "Salário", insumos: "Insumos", manutencao: "Manutenção", transporte: "Transporte", outro: "Outro",
  };
  const categoryIds = new Map<string, { id: string; name: string }>();
  for (const c of await prisma.financialCategory.findMany({ where: { ongId: ong.id } })) {
    categoryIds.set(`${c.type}:${c.name}`, { id: c.id, name: c.name });
  }
  async function categoryFor(type: string, slug: string) {
    const name = CATEGORY_NAMES[slug] ?? slug;
    const key = `${type}:${name}`;
    if (!categoryIds.has(key)) {
      const c = await prisma.financialCategory.create({ data: { ongId: ong.id, type, name } });
      categoryIds.set(key, { id: c.id, name: c.name });
    }
    return categoryIds.get(key)!;
  }

  for (const f of fin) {
    const date = d(f.date, "12:00");
    const category = await categoryFor(f.type, f.category);
    const createdAt = (f.status ?? "confirmado") === "pendente" ? d("2026-11-08", "15:00") : addHours(date, 2 + rand() * 6);
    await prisma.financial.create({
      data: {
        ongId: ong.id,
        type: f.type,
        amount: f.amount,
        description: f.description,
        category: category.name,
        categoryId: category.id,
        date,
        status: f.status ?? "confirmado",
        notes: f.notes,
        createdById: userOngId[f.by],
        createdAt,
        updatedAt: createdAt,
      },
    });
  }

  // ---------------- KANBAN ----------------
  type Task = {
    title: string;
    description: string;
    priority: "baixa" | "media" | "alta" | "urgente";
    status: "a_fazer" | "em_andamento" | "aguardando_aprovacao" | "concluido";
    created: string;
    deadline?: string;
    by: MemberKey;
    to?: MemberKey;
  };

  const tasks: Task[] = [
    { title: "Cadastrar membros da equipe no SocialElo", description: "Enviar convite para toda a diretoria e voluntários fixos.", priority: "alta", status: "concluido", created: "2026-10-01", deadline: "2026-10-05", by: "admin", to: "admin" },
    { title: "Lançar saldo e despesas fixas de outubro", description: "Aluguel, água, luz e internet.", priority: "alta", status: "concluido", created: "2026-10-02", deadline: "2026-10-08", by: "admin", to: "carla" },
    { title: "Organizar festa do Dia das Crianças", description: "Comprar brinquedos e doces, montar decoração no salão.", priority: "urgente", status: "concluido", created: "2026-10-02", deadline: "2026-10-11", by: "joao", to: "fernanda" },
    { title: "Montar e distribuir cestas básicas de outubro", description: "40 famílias cadastradas. Conferir lista atualizada.", priority: "alta", status: "concluido", created: "2026-10-06", deadline: "2026-10-12", by: "admin", to: "marcos" },
    { title: "Divulgar Bazar Solidário nas redes sociais", description: "Posts no Instagram e grupo do WhatsApp do bairro.", priority: "media", status: "concluido", created: "2026-10-07", deadline: "2026-10-15", by: "joao", to: "aline" },
    { title: "Triagem das doações de roupas para o bazar", description: "Separar por tamanho e estado de conservação.", priority: "media", status: "concluido", created: "2026-10-08", deadline: "2026-10-16", by: "joao", to: "bianca" },
    { title: "Prestação de contas parcial - Edital de Cultura", description: "Reunir notas fiscais e relatório de atividades da 1ª parcela.", priority: "urgente", status: "concluido", created: "2026-10-14", deadline: "2026-11-07", by: "renato", to: "renato" },
    { title: "Contratar professor voluntário de matemática", description: "Entrevistar candidatos indicados pela escola estadual.", priority: "media", status: "concluido", created: "2026-10-15", deadline: "2026-10-30", by: "admin", to: "joao" },
    { title: "Atualizar cadastro das famílias atendidas", description: "Revisar renda, número de dependentes e contatos.", priority: "media", status: "concluido", created: "2026-10-19", deadline: "2026-10-31", by: "admin", to: "fernanda" },
    { title: "Oficina de artesanato - turma de outubro", description: "4 encontros às quartas-feiras.", priority: "baixa", status: "concluido", created: "2026-10-05", deadline: "2026-10-28", by: "joao", to: "aline" },
    { title: "Montar e distribuir cestas básicas de novembro", description: "42 famílias. Incluir 2 novas famílias da triagem.", priority: "alta", status: "concluido", created: "2026-11-03", deadline: "2026-11-10", by: "admin", to: "marcos" },
    { title: "Fechar buffet do Jantar Beneficente", description: "Comparar 3 orçamentos e negociar sinal.", priority: "alta", status: "aguardando_aprovacao", created: "2026-10-26", deadline: "2026-11-13", by: "joao", to: "diego" },
    { title: "Relatório financeiro de outubro para a diretoria", description: "Exportar PDF do SocialElo e apresentar na reunião.", priority: "media", status: "aguardando_aprovacao", created: "2026-11-02", deadline: "2026-11-12", by: "admin", to: "carla" },
    { title: "Vender convites do Jantar Beneficente", description: "Meta: 80 convites até 20/11.", priority: "alta", status: "em_andamento", created: "2026-10-28", deadline: "2026-11-20", by: "joao", to: "bianca" },
    { title: "Campanha Natal Solidário - arrecadação de brinquedos", description: "Pontos de coleta em 3 comércios parceiros.", priority: "alta", status: "em_andamento", created: "2026-11-01", deadline: "2026-11-28", by: "admin", to: "aline" },
    { title: "Rota e inscrições da Corrida Solidária 5K", description: "Autorização da subprefeitura e formulário de inscrição.", priority: "media", status: "em_andamento", created: "2026-11-04", deadline: "2026-11-24", by: "joao", to: "diego" },
    { title: "Integrar nova voluntária ao reforço escolar", description: "Apresentar Sofia às turmas e passar o planejamento.", priority: "baixa", status: "em_andamento", created: "2026-11-05", deadline: "2026-11-14", by: "admin", to: "fernanda" },
    { title: "Consertar vazamento no banheiro da sede", description: "Chamar encanador indicado pelo Sr. Antônio.", priority: "urgente", status: "a_fazer", created: "2026-11-10", deadline: "2026-11-13", by: "carla", to: "marcos" },
    { title: "Comprar camisetas da Corrida 5K", description: "150 unidades, tamanhos P a GG.", priority: "media", status: "a_fazer", created: "2026-11-09", deadline: "2026-11-25", by: "joao", to: "diego" },
    { title: "Renovar seguro do imóvel da sede", description: "Vencimento em 30/11.", priority: "alta", status: "a_fazer", created: "2026-11-06", deadline: "2026-11-27", by: "renato", to: "renato" },
    { title: "Planejar calendário de atividades 2027", description: "Levantar datas de editais e eventos do ano.", priority: "baixa", status: "a_fazer", created: "2026-11-08", deadline: "2026-11-30", by: "admin" },
    { title: "Gravar vídeo de agradecimento aos doadores", description: "Depoimentos de 3 famílias e das crianças.", priority: "baixa", status: "a_fazer", created: "2026-11-11", deadline: "2026-11-29", by: "joao", to: "sofia" },
  ];

  const flow = ["a_fazer", "em_andamento", "aguardando_aprovacao", "concluido"] as const;

  for (const t of tasks) {
    const createdAt = d(t.created, `${String(9 + Math.floor(rand() * 8)).padStart(2, "0")}:${String(Math.floor(rand() * 60)).padStart(2, "0")}`);
    const deadline = t.deadline ? d(t.deadline, "18:00") : null;
    const finalIdx = flow.indexOf(t.status);

    // Datas das transições: concluídas terminam antes/perto do prazo; demais até hoje
    const now = d("2026-11-11", "18:00");
    const end = t.status === "concluido" && deadline ? (deadline < now ? addHours(deadline, -6 - rand() * 30) : addHours(now, -24)) : addHours(now, -2 - rand() * 20);
    const steps: Date[] = [];
    for (let i = 1; i <= finalIdx; i++) {
      const frac = i / finalIdx;
      const t0 = createdAt.getTime() + (end.getTime() - createdAt.getTime()) * frac * (0.75 + rand() * 0.25);
      steps.push(new Date(Math.max(t0, createdAt.getTime() + i * 3600 * 1000)));
    }
    const updatedAt = steps.length ? steps[steps.length - 1] : createdAt;

    const task = await prisma.kanbanTask.create({
      data: {
        title: t.title,
        description: t.description,
        priority: t.priority,
        status: t.status,
        deadline,
        ongId: ong.id,
        createdById: userId[t.by],
        assignedToId: t.to ? userId[t.to] : null,
        createdAt,
        updatedAt,
      },
    });

    await prisma.taskHistory.create({
      data: { taskId: task.id, actorUserId: userId[t.by], action: "created", newStatus: "a_fazer", createdAt },
    });
    for (let i = 1; i <= finalIdx; i++) {
      // Aprovação final costuma ser feita por quem criou a tarefa
      const actor = i === 3 ? t.by : t.to ?? t.by;
      await prisma.taskHistory.create({
        data: {
          taskId: task.id,
          actorUserId: userId[actor],
          action: "status_changed",
          previousStatus: flow[i - 1],
          newStatus: flow[i],
          createdAt: steps[i - 1],
        },
      });
    }
  }

  // ---------------- EVENTOS ----------------
  const firstNames = ["Ana", "Bruno", "Camila", "Daniel", "Eduarda", "Felipe", "Gabriela", "Henrique", "Isabela", "Júlio", "Karina", "Leonardo", "Luana", "Mateus", "Natália", "Otávio", "Paula", "Rafaela", "Samuel", "Tatiane", "Vitor", "Yasmin", "Rogério", "Cláudia", "Wesley", "Priscila", "Gustavo", "Letícia", "André", "Débora"];
  const lastNames = ["Silva", "Souza", "Oliveira", "Santos", "Lima", "Pereira", "Ferreira", "Almeida", "Costa", "Gomes", "Ribeiro", "Martins", "Carvalho", "Araújo", "Barbosa", "Moreira", "Cardoso", "Teixeira"];

  type Ev = {
    title: string;
    description: string;
    date: string;
    time: string;
    location: string;
    maxTickets: number;
    status: "ativo" | "encerrado" | "cancelado";
    created: string;
    by: MemberKey;
    guests: number;
    present?: number;
    canceled?: number;
    landing?: { template: "modern" | "warm" | "minimal"; color: string; cta: string };
  };

  const events: Ev[] = [
    {
      title: "Festa do Dia das Crianças",
      description: "Tarde de brincadeiras, pula-pula, pipoca e entrega de brinquedos para as crianças atendidas pelo instituto.",
      date: "2026-10-11", time: "14:00", location: "Sede do Instituto - Rua das Palmeiras, 245, São Mateus", maxTickets: 120,
      status: "encerrado", created: "2026-10-02", by: "joao", guests: 74, present: 66, canceled: 3,
    },
    {
      title: "Bazar Solidário de Primavera",
      description: "Roupas, calçados e utensílios a preços simbólicos. Toda a renda é revertida para o reforço escolar.",
      date: "2026-10-18", time: "09:00", location: "Salão Paroquial São Mateus", maxTickets: 200,
      status: "encerrado", created: "2026-10-05", by: "joao", guests: 112, present: 95, canceled: 6,
      landing: { template: "minimal", color: "#0f766e", cta: "Confirmar presença" },
    },
    {
      title: "Palestra: Educação Financeira para Famílias",
      description: "Encontro gratuito com orientações sobre orçamento doméstico e renegociação de dívidas.",
      date: "2026-11-07", time: "19:00", location: "Sede do Instituto - Rua das Palmeiras, 245, São Mateus", maxTickets: 40,
      status: "encerrado", created: "2026-10-22", by: "admin", guests: 36, present: 31, canceled: 1,
    },
    {
      title: "Jantar Beneficente Esperança Viva",
      description: "Noite de confraternização com música ao vivo e leilão solidário. A renda financia o Natal Solidário das 42 famílias atendidas.",
      date: "2026-11-21", time: "20:00", location: "Espaço de Eventos Villa Verde - Av. Ragueb Chohfi, 1800", maxTickets: 120,
      status: "ativo", created: "2026-10-26", by: "joao", guests: 47, canceled: 2,
      landing: { template: "modern", color: "#0F766E", cta: "Garantir meu convite" },
    },
    {
      title: "Corrida Solidária 5K",
      description: "Corrida e caminhada de 5 km pelo Parque do Carmo. Inscrição com doação de 1 kg de alimento não perecível.",
      date: "2026-11-29", time: "07:30", location: "Parque do Carmo - Portão 1", maxTickets: 300,
      status: "ativo", created: "2026-11-04", by: "joao", guests: 128, canceled: 4,
      landing: { template: "warm", color: "#ea580c", cta: "Quero correr!" },
    },
    {
      title: "Mutirão de Pintura da Sede",
      description: "Mutirão de voluntários para pintura das salas de aula.",
      date: "2026-11-15", time: "08:00", location: "Sede do Instituto - Rua das Palmeiras, 245, São Mateus", maxTickets: 25,
      status: "cancelado", created: "2026-10-29", by: "admin", guests: 9,
    },
  ];

  const usedEmails = new Set<string>();
  for (const e of events) {
    const createdAt = d(e.created, "11:00");
    const eventDate = d(e.date, e.time);
    const event = await prisma.event.create({
      data: {
        title: e.title,
        description: e.description,
        date: eventDate,
        location: e.location,
        maxTickets: e.maxTickets,
        status: e.status,
        inviteToken: crypto.randomBytes(12).toString("hex"),
        hasLandingPage: Boolean(e.landing),
        landingTemplate: e.landing?.template ?? "modern",
        primaryColor: e.landing?.color ?? "#0F766E",
        ctaText: e.landing?.cta ?? "Garantir meu Ingresso",
        bannerUrl: null,
        ongId: ong.id,
        createdById: userId[e.by],
        createdAt,
        updatedAt: createdAt,
      },
    });

    usedEmails.clear();
    const lastSignup = eventDate < d("2026-11-11", "18:00") ? addHours(eventDate, -3) : d("2026-11-11", "17:00");
    for (let i = 0; i < e.guests; i++) {
      let name = "";
      let email = "";
      do {
        const first = pick(firstNames);
        const last = `${pick(lastNames)}${rand() < 0.4 ? " " + pick(lastNames) : ""}`;
        name = `${first} ${last}`;
        const slug = name
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .toLowerCase()
          .replace(/\s+/g, ".");
        email = `${slug}${rand() < 0.3 ? Math.floor(rand() * 90 + 10) : ""}@${pick(["gmail.com", "hotmail.com", "outlook.com", "yahoo.com.br"])}`;
      } while (usedEmails.has(email));
      usedEmails.add(email);

      let status = "confirmado";
      if (e.canceled && i >= e.guests - e.canceled) status = "cancelado";
      else if (e.status === "cancelado") status = "cancelado";
      else if (e.present !== undefined && i < e.present) status = "presente";

      const guestCreated = new Date(createdAt.getTime() + (lastSignup.getTime() - createdAt.getTime()) * Math.pow(rand(), 0.7));
      const updatedAt = status === "presente" ? addHours(eventDate, rand() * 2) : status === "cancelado" ? addHours(guestCreated, 24 + rand() * 48) : guestCreated;

      await prisma.eventGuest.create({
        data: {
          eventId: event.id,
          name,
          email,
          phone: rand() < 0.8 ? `(11) 9${Math.floor(1000 + rand() * 8999)}-${Math.floor(1000 + rand() * 8999)}` : null,
          // Mesmo formato gerado pela API (event.service.ts)
          ticketCode: `EVT-${crypto.randomBytes(3).toString("hex").toUpperCase()}-${Math.floor(1000 + rand() * 9000)}`,
          status,
          createdAt: guestCreated,
          updatedAt,
        },
      });
    }
  }

  const counts = {
    membros: members.length,
    lancamentos: fin.length,
    tarefas: tasks.length,
    eventos: events.length,
    convidados: events.reduce((a, e) => a + e.guests, 0),
  };
  console.log("Seed demo concluído:", counts);
  console.log(`Login: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}  (demais membros: ${MEMBER_PASSWORD})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
