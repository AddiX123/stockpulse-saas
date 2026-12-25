import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { getReorderSuggestions } from './service.js';

export const reorderRouter = Router();
reorderRouter.use(requireAuth);

reorderRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ generatedAt: new Date().toISOString(), items: await getReorderSuggestions(_req.user!.org_id) });
  } catch (err) {
    next(err);
  }
});
