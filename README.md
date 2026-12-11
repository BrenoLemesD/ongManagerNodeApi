# 🛠️ SocialElo Node API

API RESTful desenvolvida para a plataforma **SocialElo** (antigo ONGManager), um sistema multi-tenant projetado para automação e centralização da gestão de organizações do terceiro setor (gestão de equipes/voluntários, tarefas kanban e controle financeiro).

---

## 🚀 Tecnologias Utilizadas

- **Runtime / Linguagem:** [Node.js](https://nodejs.org/) + [TypeScript](https://www.typescriptlang.org/)
- **Framework HTTP:** [Express](https://expressjs.com/)
- **ORM / Banco de Dados:** [Prisma ORM](https://www.prisma.io/) + [PostgreSQL](https://www.postgresql.org/)
- **Validação de Schemas:** [Zod](https://zod.dev/)
- **Autenticação & Segurança:** [JWT (JsonWebToken)](https://jwt.io/) via Cookie `HTTP-Only`, `bcryptjs` e `CORS`
- **Documentação:** [Swagger / OpenAPI 3.0](https://swagger.io/) (`swagger-ui-express`)

---

## 📐 Arquitetura do Projeto

O projeto adota uma **Arquitetura em Camadas (3-Tier Architecture)** para garantir separação de responsabilidades, facilidade de manutenção e alto valor acadêmico/técnico:

```text
src/
├── config/         # Conexões do banco (Prisma), variáveis de ambiente e Swagger
├── interfaces/     # Schemas Zod e Tipos TypeScript (DTOs)
├── services/       # Regras de negócio, autorização e integração com o Prisma
├── controllers/    # Manipuladores de requisições e respostas HTTP
├── routes/         # Definição de endpoints e anotações OpenAPI
├── middlewares/    # Middleware de autenticação JWT e tratamento global de erros
├── app.ts          # Configuração do Express, CORS, Cookies e Middlewares
└── server.ts       # Inicialização do servidor HTTP
```

---

## ✨ Funcionalidades e Módulos

### 🔒 1. Autenticação & Usuários (`/auth`)
- **`POST /auth/register`**: Cadastro de novos usuários.
- **`POST /auth/login`**: Autenticação com geração de cookie `HTTP-Only` seguro (`token`).
- **`GET /auth/me`**: Consulta dos dados do usuário autenticado.
- **`PATCH /auth/me`**: Atualização dos dados do perfil (nome, e-mail) e alteração de senha do usuário logado.
- **`POST /auth/forgot-password`**: Envio de e-mail de recuperação de senha 100% gratuito (Nodemailer / Ethereal).
- **`POST /auth/reset-password`**: Redefinição de senha com validação de token temporário.
- **`POST /auth/logout`**: Encerramento de sessão e remoção do cookie.

### 🏢 2. Gestão de ONGs e Voluntários (`/ong`)
- **`POST /ong`**: Criação de novas ONGs.
- **`GET /ong/user`**: Listagem de todas as ONGs associadas ao usuário logado.
- **`GET /ong/:id`**: Detalhes da ONG e nível de permissão do usuário.
- **`PUT /ong/:id`**: Edição dos dados da ONG (Nome e Descrição/CNPJ - Admin).
- **`DELETE /ong/:id`**: Exclusão da ONG via **Soft Delete** (`active: false` - Admin).
- **`GET /ong/:ongId/members`**: Listagem de membros e voluntários da ONG.
- **`POST /ong/:ongId/volunteers`**: Cadastro de novos voluntários na ONG.
- **`PATCH /ong/:ongId/members/:memberId/role`**: Alteração de cargo do membro (`gestor`, `finance_manager`, `member`).
- **`DELETE /ong/:ongId/members/:memberId`**: Remoção de membro com proteção (impede remover o único gestor ativo).
- **`GET/PUT /ong/:ongId/permissions`**: O gestor define o que cada cargo acessa (ver abaixo).

### 🔗 3. Sistema de Convites por Link (`/ong/...`)
- **`POST /ong/:id/invites`**: Geração de link de convite único da ONG (Admin).
- **`GET /ong/invites/:token`**: Consulta de detalhes públicos da ONG pelo token do convite.
- **`POST /ong/invites/:token/join`**: Aceite do convite pelo voluntário logado para entrar na ONG.

### 📋 4. Quadro Kanban & Tarefas (`/ong/:ongId/kanban`)
- **`GET /ong/:ongId/kanban/tasks`**: Listagem de tarefas com filtros por status/prioridade.
- **`POST /ong/:ongId/kanban/tasks`**: Criação de nova tarefa vinculada à ONG.
- **`PATCH /ong/:ongId/kanban/tasks/:taskId/status`**: Atualização do status da tarefa (drag-and-drop no frontend).
- **`GET /ong/:ongId/kanban/tasks/:taskId/history`**: Histórico auditável de movimentações e ações (`TaskHistory`).

### 💰 5. Gestão Financeira (`/ong/:ongId/financial`)
- **`GET /ong/:ongId/financial/transactions`**: Extrato financeiro com paginação e filtros (tipo: receita/despesa, categoria, período).
- **`GET /ong/:ongId/financial/summary`**: Resumo consolidado de saldos, total de receitas e despesas.
- **`GET /ong/:ongId/financial/export`**: Exportação de relatórios financeiros em **CSV** ou **PDF** (`?format=csv|pdf`).
- **`POST /ong/:ongId/financial/transactions`**: Lançamento de novas receitas ou despesas.
- **`PUT /ong/:ongId/financial/transactions/:id`**: Edição de lançamento financeiro existente.
- **`DELETE /ong/:ongId/financial/transactions/:id`**: Exclusão de lançamento financeiro.
- **`GET/POST /ong/:ongId/financial/categories`** e **`PATCH/DELETE /ong/:ongId/financial/categories/:categoryId`**: Categorias cadastradas por organização, separadas por receita e despesa. Todo lançamento usa uma categoria cadastrada (`categoryId`); renomear atualiza os lançamentos e só é possível excluir categoria sem uso. Organizações novas já começam com categorias padrão.

---

## 📚 Documentação Swagger UI

A documentação interativa da API (OpenAPI 3.0) é gerada automaticamente e pode ser acessada após iniciar o servidor no navegador:

👉 **`http://localhost:3333/api-docs`**

---

## 🛠️ Configuração e Instalação

### Pré-requisitos
- **Node.js** (v18 ou superior)
- **PostgreSQL** em execução (ou **Docker**: `docker compose up -d` sobe o Postgres na porta 5434 usando as variáveis `POSTGRES_*` do `.env`)

### 1. Clonar o Repositório e Instalar Dependências
```bash
git clone https://github.com/BrenoLemesD/ongManagerNodeApi.git
cd ongManagerNodeApi
npm install
```

### 2. Configurar Variáveis de Ambiente (`.env`)
Copie o `.env.example` para `.env` e preencha (o exemplo já aponta para o Postgres do Docker). Variáveis principais:
```env
PORT=3333
DATABASE_URL="postgresql://usuario:senha@localhost:5432/ongmanager?schema=public"
JWT_SECRET="sua_chave_secreta_jwt_aqui"
FRONTEND_URL="http://localhost:5173"
# Opcional (apenas desenvolvimento/demonstração offline): mostra no console o código de
# verificação e o link de recuperação de senha, sem bloquear o fluxo se o e-mail falhar
# MAIL_DEV_FALLBACK=true
```

### Dados de demonstração (opcional)
Cria o usuário `admin@gmail.com` (administrador do sistema e gestor da demo) e a ONG "Instituto Esperança Viva" com dados de outubro e novembro de 2026 (membros, financeiro, tarefas e eventos). Pode ser executado novamente: recria apenas os dados da demonstração.
```bash
npm run seed:demo
```

### Banco que já tinha dados antes dos perfis e categorias
Depois de aplicar as migrations, converte o cargo `admin` em `gestor` e transforma as categorias antigas (texto livre) em categorias cadastradas. Pode rodar mais de uma vez.
```bash
npm run db:migrate-data
```

### Administrador do sistema
```bash
npm run superadmin -- seu@email.com           # promove
npm run superadmin -- seu@email.com --remove  # volta a usuário comum
```

### 3. Executar as Migrações do Prisma
```bash
npx prisma generate
npx prisma migrate deploy
```
O histórico do banco fica em `prisma/migrations/` (a `0_init` é a baseline com o schema inicial).

- **Mudou o `schema.prisma`?** Rode `npm run prisma:migrate -- --name descricao-curta`: gera a pasta da migration com o `.sql` e aplica no banco local. A migration vai no mesmo commit da mudança no schema.
- **Produção:** `npm run prisma:deploy` aplica só as migrations pendentes, sem apagar dados.
- **Banco criado antes das migrations (com `db push`):** rode uma vez `npx prisma migrate resolve --applied 0_init` para marcar a baseline como já aplicada.

### 4. Iniciar o Servidor de Desenvolvimento
```bash
npm run dev
```
O servidor estará rodando em **`http://localhost:3333`**.

---

## 🛡️ Perfis e Permissões

**Plataforma**
- **Administrador do sistema** (`User.role = "superadmin"`): dono do SocialElo. Vê todas as organizações e entra em qualquer uma com acesso total, mesmo sem ser membro.

**Organização** (`UserOng.role`)
- **`gestor`**: quem criou ou gerencia a organização. Acesso total, sempre: membros, cargos, permissões, tarefas, financeiro e eventos.
- **`finance_manager`** (gestor financeiro) e **`member`** (voluntário): o gestor define o que cada cargo acessa em `PUT /ong/:ongId/permissions`:

| Permissão | Valores | Padrão gestor financeiro | Padrão voluntário |
|---|---|---|---|
| `tasksScope` | `all` (todas as tarefas) ou `own` (só as atribuídas à pessoa) | `own` | `own` |
| `tasksManage` | criar, editar, atribuir, concluir e excluir tarefas | `false` | `false` |
| `finance` | `none`, `view` ou `manage` | `manage` | `view` |
| `events` | `none`, `view` ou `manage` | `view` | `view` |

As regras ficam em `src/services/access.service.ts` (`getOngAccess` e os `require*`), usadas por todos os serviços.

---

## 📄 Licença

Este projeto é desenvolvido para fins acadêmicos como parte do Trabalho de Conclusão de Curso (TCC).
