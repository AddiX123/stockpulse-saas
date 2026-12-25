import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { getDashboardSummary, listLowStock } from './service.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/summary', async (req, res, next) => {
  try {
    res.json(await getDashboardSummary(req.user!.org_id));
  } catch (err) {
    next(err);
  }
});

dashboardRouter.get('/low-stock', async (req, res, next) => {
  try {
    res.json(await listLowStock(req.user!.org_id));
  } catch (err) {
    next(err);
  }
});
