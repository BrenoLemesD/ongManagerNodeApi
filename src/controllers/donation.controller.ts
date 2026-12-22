import { Request, Response, NextFunction } from "express";
import {
  donorSchema,
  listDonorsQuerySchema,
  donationSchema,
  listDonationsQuerySchema,
  donationSummaryQuerySchema,
  updateDonationStatusSchema,
} from "../interfaces/donation.interface.js";
import { DonorService } from "../services/donor.service.js";
import { DonationService } from "../services/donation.service.js";

const donorService = new DonorService();
const donationService = new DonationService();

export class DonationController {
  async listDonors(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listDonorsQuerySchema.parse(req.query);
      res.status(200).json(await donorService.list(req.user!.id, req.params.ongId, query));
    } catch (error) {
      next(error);
    }
  }

  async createDonor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = donorSchema.parse(req.body);
      res.status(201).json(await donorService.create(req.user!.id, req.params.ongId, data));
    } catch (error) {
      next(error);
    }
  }

  async updateDonor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = donorSchema.parse(req.body);
      const { ongId, donorId } = req.params;
      res.status(200).json(await donorService.update(req.user!.id, ongId, donorId, data));
    } catch (error) {
      next(error);
    }
  }

  async deleteDonor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ongId, donorId } = req.params;
      res.status(200).json(await donorService.remove(req.user!.id, ongId, donorId));
    } catch (error) {
      next(error);
    }
  }

  async listDonations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listDonationsQuerySchema.parse(req.query);
      res.status(200).json(await donationService.list(req.user!.id, req.params.ongId, query));
    } catch (error) {
      next(error);
    }
  }

  async getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = donationSummaryQuerySchema.parse(req.query);
      res.status(200).json(await donationService.getSummary(req.user!.id, req.params.ongId, query));
    } catch (error) {
      next(error);
    }
  }

  async createDonation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = donationSchema.parse(req.body);
      res.status(201).json(await donationService.create(req.user!.id, req.params.ongId, data));
    } catch (error) {
      next(error);
    }
  }

  async updateDonation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = donationSchema.parse(req.body);
      const { ongId, donationId } = req.params;
      res.status(200).json(await donationService.update(req.user!.id, ongId, donationId, data));
    } catch (error) {
      next(error);
    }
  }

  async updateDonationStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = updateDonationStatusSchema.parse(req.body);
      const { ongId, donationId } = req.params;
      res.status(200).json(await donationService.updateStatus(req.user!.id, ongId, donationId, data));
    } catch (error) {
      next(error);
    }
  }

  async deleteDonation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ongId, donationId } = req.params;
      res.status(200).json(await donationService.remove(req.user!.id, ongId, donationId));
    } catch (error) {
      next(error);
    }
  }
}
