/**
 * Define (ou remove) o administrador do sistema, o dono da plataforma SocialElo.
 * Ele entra em qualquer organização com acesso total.
 *
 * Uso:
 *   npm run superadmin -- email@dominio.com          promove
 *   npm run superadmin -- email@dominio.com --remove volta a ser usuário comum
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const [email, flag] = process.argv.slice(2);
  if (!email) {
    console.error("Informe o e-mail: npm run superadmin -- email@dominio.com [--remove]");
    process.exit(1);
  }

  const role = flag === "--remove" ? "user" : "superadmin";
  const user = await prisma.user.update({ where: { email: email.trim().toLowerCase() }, data: { role } }).catch(() => null);
  if (!user) {
    console.error(`Usuário ${email} não encontrado.`);
    process.exit(1);
  }
  console.log(`${user.name} <${user.email}> agora é: ${role}`);
}

main().finally(() => prisma.$disconnect());
