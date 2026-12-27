import { Router } from 'express';
import { requireAuth, requireOwner } from '../auth/middleware.js';
import { parseBody } from '../http/validate.js';
import { listLowStock } from '../dashboard/service.js';
import { addStockMovement, stockMovementSchema } from '../movements/service.js';
import { config } from '../config.js';
import { assertCanWrite, getOrgBilling, hasProAccess } from '../billing/entitlements.js';
import {
  createProduct,
  getProductDetail,
  listProducts,
  productInputSchema,
  updateProduct,
  updateProductSchema,
} from './service.js';
import { exportProductsCsv, importProductsCsv } from './csv.js';

export const productsRouter = Router();
productsRouter.use(requireAuth);

productsRouter.get('/low-stock', async (req, res, next) => {
  try {
    res.json(await listLowStock(req.user!.org_id));
  } catch (err) {
    next(err);
  }
});

productsRouter.get('/export.csv', async (req, res, next) => {
  try {
    const csv = await exportProductsCsv(req.user!.org_id);
    res
      .type('text/csv')
      .set('Content-Disposition', 'attachment; filename="products.csv"')
      .send(csv);
  } catch (err) {
    next(err);
  }
});

productsRouter.post('/import', requireOwner, async (req, res, next) => {
  try {
    const csv = req.body;
    if (typeof csv !== 'string') {
      throw new Error('Expected a raw CSV body with Content-Type: text/csv');
    }
    const org = await getOrgBilling(req.user!.org_id);
    assertCanWrite(org);
    const maxProducts = hasProAccess(org) ? Number.POSITIVE_INFINITY : config.freeProductLimit;
    res.status(201).json(await importProductsCsv(req.user!.org_id, csv, maxProducts));
  } catch (err) {
    next(err);
  }
});

productsRouter.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const lowStock =
      req.query.lowStock === 'true'
        ? true
        : req.query.lowStock === 'false'
          ? false
          : undefined;
    const includeInactive = req.query.includeInactive === 'true';
    const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
    const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0);

    res.json(
      await listProducts(req.user!.org_id, {
        search,
        lowStock,
        includeInactive,
        limit,
        offset,
      }),
    );
  } catch (err) {
    next(err);
  }
});

productsRouter.post('/', requireOwner, async (req, res, next) => {
  try {
    const input = parseBody(productInputSchema, req.body);
    res.status(201).json(await createProduct(req.user!.org_id, input));
  } catch (err) {
    next(err);
  }
});

productsRouter.get('/:id', async (req, res, next) => {
  try {
    res.json(await getProductDetail(req.user!.org_id, req.params.id));
  } catch (err) {
    next(err);
  }
});

productsRouter.patch('/:id', requireOwner, async (req, res, next) => {
  try {
    const input = parseBody(updateProductSchema, req.body);
    res.json(await updateProduct(req.user!.org_id, req.params.id, input));
  } catch (err) {
    next(err);
  }
});

productsRouter.post('/:id/stock-movements', requireOwner, async (req, res, next) => {
  try {
    const input = parseBody(stockMovementSchema, req.body);
    const movement = await addStockMovement(
      req.user!.org_id,
      req.params.id,
      input,
      req.user!.id,
    );
    res.status(201).json(movement);
  } catch (err) {
    next(err);
  }
});
