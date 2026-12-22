import { Router } from "express";
import { DonationController } from "../controllers/donation.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const router = Router({ mergeParams: true });
const controller = new DonationController();

router.use(authMiddleware);

/**
 * @openapi
 * /ong/{ongId}/donors:
 *   get:
 *     summary: Listar doadores (paginado, com total doado)
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: skip, schema: { type: integer } }
 *       - { in: query, name: take, schema: { type: integer } }
 *     responses:
 *       200: { description: Doadores da organização. }
 *   post:
 *     summary: Cadastrar doador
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
 *             required: [name, type]
 *             properties:
 *               name: { type: string }
 *               type: { type: string, enum: [pf, pj] }
 *               document: { type: string }
 *               email: { type: string }
 *               phone: { type: string }
 *               notes: { type: string }
 *     responses:
 *       201: { description: Doador criado. }
 *       409: { description: CPF/CNPJ já cadastrado. }
 */
router.get("/", controller.listDonors);
router.post("/", controller.createDonor);

/**
 * @openapi
 * /ong/{ongId}/donors/{donorId}:
 *   put:
 *     summary: Atualizar doador (mesmo corpo do cadastro)
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: path, name: donorId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Doador atualizado. }
 *   delete:
 *     summary: Excluir doador (anonimiza se houver doações, LGPD)
 *     tags: [Doações]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: ongId, required: true, schema: { type: string } }
 *       - { in: path, name: donorId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Doador excluído ou anonimizado. }
 */
router.put("/:donorId", controller.updateDonor);
router.delete("/:donorId", controller.deleteDonor);

export default router;
