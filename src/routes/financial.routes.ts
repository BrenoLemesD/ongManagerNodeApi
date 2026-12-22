import { Router } from "express";
import { FinancialController } from "../controllers/financial.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const router = Router({ mergeParams: true });
const financialController = new FinancialController();

router.use(authMiddleware);

/**
 * @openapi
 * /ong/{ongId}/financial/categories:
 *   get:
 *     summary: Listar categorias de lançamento da organização (com quantidade de uso)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Categorias de receita e despesa.
 *   post:
 *     summary: Criar categoria (quem gerencia o financeiro)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [type, name]
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [receita, despesa]
 *               name:
 *                 type: string
 *     responses:
 *       201:
 *         description: Categoria criada.
 *       409:
 *         description: Já existe categoria com esse nome.
 */
router.get("/categories", financialController.listCategories);
router.post("/categories", financialController.createCategory);

/**
 * @openapi
 * /ong/{ongId}/financial/categories/{categoryId}:
 *   patch:
 *     summary: Renomear categoria (atualiza o nome nos lançamentos)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: categoryId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:
 *                 type: string
 *     responses:
 *       200:
 *         description: Categoria renomeada.
 *   delete:
 *     summary: Excluir categoria sem lançamentos
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: categoryId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Categoria excluída.
 *       409:
 *         description: Categoria em uso.
 */
router.patch("/categories/:categoryId", financialController.updateCategory);
router.delete("/categories/:categoryId", financialController.deleteCategory);

/**
 * @openapi
 * /ong/{ongId}/financial/projects:
 *   get:
 *     summary: Listar projetos da organização (com quantidade de lançamentos)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Projetos ativos e arquivados.
 *   post:
 *     summary: Criar projeto (quem gerencia o financeiro)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:
 *                 type: string
 *     responses:
 *       201:
 *         description: Projeto criado.
 *       409:
 *         description: Já existe projeto com esse nome.
 */
router.get("/projects", financialController.listProjects);
router.post("/projects", financialController.createProject);

/**
 * @openapi
 * /ong/{ongId}/financial/projects/{projectId}:
 *   patch:
 *     summary: Renomear, arquivar ou reativar projeto
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               active:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Projeto atualizado.
 *   delete:
 *     summary: Excluir projeto sem lançamentos
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Projeto excluído.
 *       409:
 *         description: Projeto com lançamentos.
 */
router.patch("/projects/:projectId", financialController.updateProject);
router.delete("/projects/:projectId", financialController.deleteProject);

/**
 * @openapi
 * /ong/{ongId}/financial/accounts:
 *   get:
 *     summary: Listar contas bancárias e caixas, com saldo atual
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Contas da organização (saldo = inicial + confirmados). }
 *   post:
 *     summary: Cadastrar conta
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, type]
 *             properties:
 *               name: { type: string }
 *               type: { type: string, enum: [corrente, poupanca, caixa, aplicacao, outro] }
 *               bankName: { type: string }
 *               agency: { type: string }
 *               accountNumber: { type: string }
 *               pixKey: { type: string }
 *               initialBalance: { type: number }
 *               active: { type: boolean }
 *     responses:
 *       201: { description: Conta criada. }
 *       409: { description: Já existe conta com esse nome. }
 */
router.get("/accounts", financialController.listAccounts);
router.post("/accounts", financialController.createAccount);

/**
 * @openapi
 * /ong/{ongId}/financial/accounts/{accountId}:
 *   put:
 *     summary: Atualizar conta (mesmo corpo do cadastro; active=false arquiva)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: path, name: accountId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Conta atualizada. }
 *   delete:
 *     summary: Excluir conta sem movimentação
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: path, name: accountId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Conta excluída. }
 *       409: { description: Conta com lançamentos ou doações. }
 */
router.put("/accounts/:accountId", financialController.updateAccount);
router.delete("/accounts/:accountId", financialController.deleteAccount);

/**
 * @openapi
 * /ong/{ongId}/financial:
 *   post:
 *     summary: Criar novo lançamento financeiro (cargos que gerenciam o financeiro)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [type, amount, description, categoryId, date]
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [receita, despesa]
 *               amount:
 *                 type: number
 *                 example: 1500.50
 *               description:
 *                 type: string
 *               categoryId:
 *                 type: string
 *               projectId:
 *                 type: string
 *                 nullable: true
 *                 description: Vazio ou null = lançamento geral
 *               date:
 *                 type: string
 *                 format: date
 *               status:
 *                 type: string
 *                 enum: [pendente, confirmado]
 *               notes:
 *                 type: string
 *     responses:
 *       201:
 *         description: Lançamento criado.
 *   get:
 *     summary: Listar lançamentos financeiros da ONG com filtros e paginação
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: skip
 *         schema:
 *           type: integer
 *       - in: query
 *         name: take
 *         schema:
 *           type: integer
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [receita, despesa]
 *       - in: query
 *         name: categoryId
 *         schema:
 *           type: string
 *       - in: query
 *         name: projectId
 *         description: Id do projeto, ou "geral" para lançamentos sem projeto
 *         schema:
 *           type: string
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Lista paginada de lançamentos financeiros.
 */
router.post("/", financialController.createTransaction);
router.get("/", financialController.listTransactions);

/**
 * @openapi
 * /ong/{ongId}/financial/summary:
 *   get:
 *     summary: Obter resumo financeiro (Total Receitas, Despesas e Saldo)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: projectId
 *         description: Id do projeto, ou "geral" para lançamentos sem projeto
 *         schema:
 *           type: string
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Métricas financeiras e saldo da ONG.
 */
router.get("/summary", financialController.getSummary);

/**
 * @openapi
 * /ong/{ongId}/financial/export:
 *   get:
 *     summary: Exportar relatório financeiro em formato CSV ou PDF
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [csv, pdf]
 *           default: csv
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [receita, despesa]
 *       - in: query
 *         name: categoryId
 *         schema:
 *           type: string
 *       - in: query
 *         name: projectId
 *         description: Id do projeto, ou "geral" para lançamentos sem projeto
 *         schema:
 *           type: string
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Arquivo CSV ou PDF gerado para download.
 */
router.get("/export", financialController.exportTransactions);

/**
 * @openapi
 * /ong/{ongId}/financial/{id}:
 *   put:
 *     summary: Editar lançamento financeiro (Admin)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Lançamento atualizado.
 *   delete:
 *     summary: Excluir lançamento financeiro (Admin)
 *     tags: [Financeiro]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ongId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Lançamento excluído.
 */
router.put("/:id", financialController.updateTransaction);
router.delete("/:id", financialController.deleteTransaction);

export default router;
