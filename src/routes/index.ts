import { Router } from "express";
import authRoutes from "./auth.routes.js";
import ongRoutes from "./ong.routes.js";
import kanbanRoutes from "./kanban.routes.js";
import financialRoutes from "./financial.routes.js";
import eventRoutes from "./event.routes.js";
import donorRoutes from "./donor.routes.js";
import donationRoutes from "./donation.routes.js";
import publicEventRoutes from "./publicEvent.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/ong", ongRoutes);
router.use("/ong/:ongId/kanban", kanbanRoutes);
router.use("/ong/:ongId/financial", financialRoutes);
router.use("/ong/:ongId/events", eventRoutes);
router.use("/ong/:ongId/donors", donorRoutes);
router.use("/ong/:ongId/donations", donationRoutes);
router.use("/events/public", publicEventRoutes);

export default router;

