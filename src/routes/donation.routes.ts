import { Router } from "express";
import { DonationController } from "../controllers/donation.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const router = Router({ mergeParams: true });
const controller = new DonationController();

router.use(authMiddleware);

/**
 * @openapi
 * /ong/{ongId}/donations:
 *   get:
 *     summary: Listar doações (paginado, com filtros)
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: query, name: status, schema: { type: string, enum: [pendente, aprovada, recusada] } }
 *       - { in: query, name: method, schema: { type: string } }
 *       - { in: query, name: donorId, schema: { type: string } }
 *       - { in: query, name: search, description: Nome do doador, schema: { type: string } }
 *     responses:
 *       200: { description: Doações da organização. }
 *   post:
 *     summary: Registrar doação (aprovada se quem registra gerencia o financeiro, senão pendente)
 *     tags: [Doações]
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
 *             required: [amount, date, method]
 *             properties:
 *               donorId: { type: string, nullable: true }
 *               amount: { type: number }
 *               date: { type: string, format: date-time }
 *               method: { type: string, enum: [pix, dinheiro, transferencia, cartao, boleto, outro] }
 *               notes: { type: string }
 *     responses:
 *       201: { description: Doação registrada. }
 */
router.get("/", controller.listDonations);
router.post("/", controller.createDonation);

/**
 * @openapi
 * /ong/{ongId}/donations/summary:
 *   get:
 *     summary: Indicadores do mês (total, doações, doadores, formas de pagamento, pendentes)
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Resumo das doações. }
 */
router.get("/summary", controller.getSummary);

/**
 * @openapi
 * /ong/{ongId}/donations/{donationId}:
 *   put:
 *     summary: Editar doação pendente
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: path, name: donationId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Doação atualizada. }
 *       409: { description: Doação não está pendente. }
 *   delete:
 *     summary: Excluir doação pendente ou recusada
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: path, name: donationId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Doação excluída. }
 * /ong/{ongId}/donations/{donationId}/status:
 *   patch:
 *     summary: Aprovar, recusar ou estornar (quem gerencia o financeiro)
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: path, name: donationId, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [aprovada, recusada] }
 *     responses:
 *       200: { description: Status alterado; o financeiro é atualizado junto. }
 *       409: { description: Mudança de status não permitida. }
 */
router.put("/:donationId", controller.updateDonation);
router.delete("/:donationId", controller.deleteDonation);
router.patch("/:donationId/status", controller.updateDonationStatus);

export default router;
