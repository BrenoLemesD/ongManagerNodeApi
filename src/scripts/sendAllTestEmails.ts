/**
 * Mostra todos os e-mails do sistema, preenchidos com dados de exemplo.
 *
 *   npm run emails:preview                 grava os HTML em tmp/emails/ (não precisa de SMTP)
 *   npm run emails:enviar -- voce@email.com envia os 8 e-mails para o endereço informado
 *
 * O envio usa o SMTP do .env (SMTP_HOST, SMTP_USER, SMTP_PASS...). Sem ele, cai no
 * Ethereal (caixa de teste): nada chega na caixa real e o console mostra o link de cada e-mail.
 */
import fs from "fs";
import path from "path";
import { sendMail } from "../config/mail.js";
import { env } from "../config/env.js";
import { resetPasswordEmailTemplate } from "../templates/emails/resetPassword.template.js";
import { verificationCodeEmailTemplate } from "../templates/emails/verificationCode.template.js";
import { taskAssignedEmailTemplate } from "../templates/emails/taskAssigned.template.js";
import { taskCompletedEmailTemplate } from "../templates/emails/taskCompleted.template.js";
import { eventTicketEmailTemplate } from "../templates/emails/eventTicket.template.js";
import { volunteerWelcomeEmailTemplate } from "../templates/emails/volunteerWelcome.template.js";
import { memberRoleUpdatedEmailTemplate } from "../templates/emails/memberRoleUpdated.template.js";
import { passwordChangedEmailTemplate } from "../templates/emails/passwordChanged.template.js";

const FRONT = env.FRONTEND_URL || "http://localhost:5173";
const ONG = "Instituto Esperança Viva";
const now = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

function buildEmails(recipient: string) {
  return [
    {
      slug: "01-recuperacao-senha",
      subject: "Recuperação de Senha - SocialElo",
      html: resetPasswordEmailTemplate({
        name: "Breno Lemes",
        resetUrl: `${FRONT}/reset-password?token=demo-token-123456`,
      }),
    },
    {
      slug: "02-codigo-verificacao",
      subject: "Código de Verificação - SocialElo",
      html: verificationCodeEmailTemplate({ code: "849203", ongName: ONG }),
    },
    {
      slug: "03-tarefa-atribuida",
      subject: "[Nova tarefa] Organizar Bazar Beneficente",
      html: taskAssignedEmailTemplate({
        userName: "Breno Lemes",
        ongName: ONG,
        taskTitle: "Organizar Bazar Beneficente e Triagem de Doações",
        taskDescription:
          "Separar roupas e calçados por tamanho, precificar itens e montar a estrutura de caixas no pátio principal da sede.",
        priority: "alta",
        deadline: "25/09/2026",
        assignedByName: "Coordenação Geral",
        boardUrl: `${FRONT}/kanban`,
      }),
    },
    {
      slug: "04-tarefa-concluida",
      subject: "[Tarefa concluída] Entrega de 150 Cestas Básicas",
      html: taskCompletedEmailTemplate({
        adminName: "Breno Lemes",
        ongName: ONG,
        taskTitle: "Entrega de 150 Cestas Básicas às Famílias Cadastradas",
        taskDescription:
          "Distribuição concluída no bairro Jardim Primavera. Todos os comprovantes de entrega foram assinados.",
        completedByName: "Maria Souza",
        completedByEmail: "maria.souza@exemplo.org",
        completedAt: now(),
        taskPriority: "urgente",
        boardUrl: `${FRONT}/kanban`,
      }),
    },
    {
      slug: "05-ingresso-evento",
      subject: "[Ingresso confirmado] 10ª Noite da Pizza Solidária",
      html: eventTicketEmailTemplate({
        guestName: "Breno Lemes",
        ongName: ONG,
        eventTitle: "10ª Noite da Pizza Solidária & Música ao Vivo",
        eventDate: "15 de outubro de 2026 às 19:30",
        eventLocation: "Salão Comunitário São José - Rua das Flores, 500",
        ticketCode: "EVT-SOLIDARIO-9421",
        eventUrl: `${FRONT}/eventos/demo-evento-id`,
      }),
    },
    {
      slug: "06-boas-vindas-voluntario",
      subject: `[Boas-vindas] Você agora faz parte da organização ${ONG}`,
      html: volunteerWelcomeEmailTemplate({
        userName: "Breno Lemes",
        ongName: ONG,
        userEmail: recipient,
        roleTitle: "Voluntário(a)",
        loginUrl: `${FRONT}/`,
      }),
    },
    {
      slug: "07-cargo-atualizado",
      subject: "[Cargo atualizado] Seu cargo agora é Gestor(a) financeiro",
      html: memberRoleUpdatedEmailTemplate({
        userName: "Breno Lemes",
        ongName: ONG,
        newRoleLabel: "Gestor(a) financeiro",
        dashboardUrl: `${FRONT}/dashboard`,
      }),
    },
    {
      slug: "08-senha-alterada",
      subject: "[Segurança] Sua senha foi alterada no SocialElo",
      html: passwordChangedEmailTemplate({
        userName: "Breno Lemes",
        changedAt: now(),
        supportUrl: `${FRONT}/forgot-password`,
      }),
    },
  ];
}

function preview() {
  const dir = path.resolve("tmp/emails");
  fs.mkdirSync(dir, { recursive: true });
  const emails = buildEmails("voluntario@exemplo.org");

  const links = emails
    .map((e) => `<li><a href="${e.slug}.html" target="view">${e.slug}</a> <small>${e.subject}</small></li>`)
    .join("\n");
  fs.writeFileSync(
    path.join(dir, "index.html"),
    `<!doctype html><meta charset="utf-8"><title>E-mails SocialElo</title>
<body style="margin:0;display:flex;height:100vh;font-family:system-ui">
<ul style="width:340px;padding:16px 24px;overflow:auto;line-height:2">${links}</ul>
<iframe name="view" src="${emails[0].slug}.html" style="flex:1;border:0;border-left:1px solid #ddd"></iframe></body>`,
  );
  for (const e of emails) fs.writeFileSync(path.join(dir, `${e.slug}.html`), e.html);

  console.log(`${emails.length} e-mails gravados em ${dir}`);
  console.log(`Abra ${path.join(dir, "index.html")} no navegador.`);
}

async function send(recipient: string) {
  const emails = buildEmails(recipient);
  console.log(`Enviando ${emails.length} e-mails para ${recipient}...\n`);
  for (const [i, e] of emails.entries()) {
    console.log(`${i + 1}/${emails.length} ${e.slug}`);
    await sendMail({ to: recipient, subject: `${i + 1}. ${e.subject}`, html: e.html });
    // Intervalo curto para o provedor não tratar como rajada
    await new Promise((r) => setTimeout(r, 1200));
  }
  console.log("\nPronto.");
}

const arg = process.argv[2];

if (!arg || arg === "--preview") {
  preview();
} else if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(arg)) {
  send(arg).catch((err) => {
    console.error("Erro ao enviar:", err);
    process.exit(1);
  });
} else {
  console.error("Uso: npm run emails:preview  |  npm run emails:enviar -- voce@email.com");
  process.exit(1);
}
