import { Router } from 'express';
import { requireAuth, requireOwner } from '../auth/middleware.js';
import { parseBody } from '../http/validate.js';
import {
  createSupplier,
  deleteSupplier,
  getSupplier,
  listSuppliers,
  supplierInputSchema,
  updateSupplier,
  updateSupplierSchema,
} from './service.js';

export const suppliersRouter = Router();
suppliersRouter.use(requireAuth);

suppliersRouter.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const active = req.query.active === 'true'
      ? true
      : req.query.active === 'false'
        ? false
        : undefined;
    const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
    const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0);

    res.json(
      await listSuppliers(req.user!.org_id, { search, active, limit, offset }),
    );
  } catch (err) {
    next(err);
  }
});

suppliersRouter.post('/', requireOwner, async (req, res, next) => {
  try {
    const input = parseBody(supplierInputSchema, req.body);
    res.status(201).json(await createSupplier(req.user!.org_id, input));
  } catch (err) {
    next(err);
  }
});

suppliersRouter.get('/:id', async (req, res, next) => {
  try {
    res.json(await getSupplier(req.user!.org_id, req.params.id));
  } catch (err) {
    next(err);
  }
});

suppliersRouter.patch('/:id', requireOwner, async (req, res, next) => {
  try {
    const input = parseBody(updateSupplierSchema, req.body);
    res.json(await updateSupplier(req.user!.org_id, req.params.id, input));
  } catch (err) {
    next(err);
  }
});

suppliersRouter.delete('/:id', requireOwner, async (req, res, next) => {
  try {
    await deleteSupplier(req.user!.org_id, req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
