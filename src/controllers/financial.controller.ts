import { Request, Response, NextFunction } from "express";
import { FinancialService } from "../services/financial.service.js";
import {
  createFinancialSchema,
  updateFinancialSchema,
  listFinancialQuerySchema,
  summaryFinancialQuerySchema,
  createCategorySchema,
  updateCategorySchema,
  exportFinancialQuerySchema,
  createProjectSchema,
  updateProjectSchema,
  bankAccountSchema,
} from "../interfaces/financial.interface.js";
import { FinancialCategoryService } from "../services/financialCategory.service.js";
import { ProjectService } from "../services/project.service.js";
import { BankAccountService } from "../services/bankAccount.service.js";

const financialService = new FinancialService();
const categoryService = new FinancialCategoryService();
const projectService = new ProjectService();
const bankAccountService = new BankAccountService();

export class FinancialController {
  async createTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ongId = req.params.ongId;
      const data = createFinancialSchema.parse(req.body);
      const transaction = await financialService.createTransaction(req.user!.id, ongId, data);
      res.status(201).json(transaction);
    } catch (error) {
      next(error);
    }
  }

  async listTransactions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ongId = req.params.ongId;
      const query = listFinancialQuerySchema.parse(req.query);
      const result = await financialService.listTransactions(req.user!.id, ongId, query);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ongId = req.params.ongId;
      const query = summaryFinancialQuerySchema.parse(req.query);
      const summary = await financialService.getSummary(req.user!.id, ongId, query);
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  }

  async updateTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ongId, id } = req.params;
      const data = updateFinancialSchema.parse(req.body);
      const updated = await financialService.updateTransaction(req.user!.id, ongId, id, data);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  }

  async deleteTransaction(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ongId, id } = req.params;
      const result = await financialService.deleteTransaction(req.user!.id, ongId, id);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async exportTransactions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ongId = req.params.ongId;
      const { format, ...query } = exportFinancialQuerySchema.parse(req.query);

      const fileData = await financialService.exportTransactions(req.user!.id, ongId, query, format);

      res.setHeader("Content-Type", fileData.contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${fileData.filename}"`);
      res.send(fileData.buffer);
    } catch (error) {
      next(error);
    }
  }

  async listProjects(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await projectService.list(req.user!.id, req.params.ongId));
    } catch (error) {
      next(error);
    }
  }

  async createProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = createProjectSchema.parse(req.body);
      res.status(201).json(await projectService.create(req.user!.id, req.params.ongId, data));
    } catch (error) {
      next(error);
    }
  }

  async updateProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = updateProjectSchema.parse(req.body);
      const { ongId, projectId } = req.params;
      res.status(200).json(await projectService.update(req.user!.id, ongId, projectId, data));
    } catch (error) {
      next(error);
    }
  }

  async deleteProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ongId, projectId } = req.params;
      res.status(200).json(await projectService.remove(req.user!.id, ongId, projectId));
    } catch (error) {
      next(error);
    }
  }

  async listAccounts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await bankAccountService.list(req.user!.id, req.params.ongId));
    } catch (error) {
      next(error);
    }
  }

  async createAccount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = bankAccountSchema.parse(req.body);
      res.status(201).json(await bankAccountService.create(req.user!.id, req.params.ongId, data));
    } catch (error) {
      next(error);
    }
  }

  async updateAccount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = bankAccountSchema.parse(req.body);
      const { ongId, accountId } = req.params;
      res.status(200).json(await bankAccountService.update(req.user!.id, ongId, accountId, data));
    } catch (error) {
      next(error);
    }
  }

  async deleteAccount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ongId, accountId } = req.params;
      res.status(200).json(await bankAccountService.remove(req.user!.id, ongId, accountId));
    } catch (error) {
      next(error);
    }
  }

  async listCategories(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await categoryService.list(req.user!.id, req.params.ongId));
    } catch (error) {
      next(error);
    }
  }

  async createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = createCategorySchema.parse(req.body);
      res.status(201).json(await categoryService.create(req.user!.id, req.params.ongId, data));
    } catch (error) {
      next(error);
    }
  }

  async updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = updateCategorySchema.parse(req.body);
      const { ongId, categoryId } = req.params;
      res.status(200).json(await categoryService.update(req.user!.id, ongId, categoryId, data));
    } catch (error) {
      next(error);
    }
  }

  async deleteCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ongId, categoryId } = req.params;
      res.status(200).json(await categoryService.remove(req.user!.id, ongId, categoryId));
    } catch (error) {
      next(error);
    }
  }
}
