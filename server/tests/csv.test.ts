import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { registerOrg, truncateAll } from './helpers.js';

const csvHeaders = 'sku,name,costPrice,sellingPrice,reorderPoint,supplierName,leadTimeDays,active';

describe('CSV import/export', () => {
  beforeEach(truncateAll);

  it('exports products as CSV and imports new and updated rows with supplier creation', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const existing = await agent
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({ sku: 'CSV-01', name: 'Old Name', costPrice: '1.00', sellingPrice: '3.00', reorderPoint: 2 });
    expect(existing.status).toBe(201);

    const exportRes = await agent.get('/api/products/export.csv');
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toContain('text/csv');
    expect(exportRes.text).toContain('sku,name,costPrice,sellingPrice,reorderPoint,supplierName,leadTimeDays,active');
    expect(exportRes.text).toContain('CSV-01');

    const importCsv = [
      csvHeaders,
      'CSV-01,Updated Name,1.50,3.75,5,New Supplier,9,true',
      'CSV-02,New Product,2.00,6.00,10,New Supplier,9,false',
    ].join('\n');

    const importRes = await agent
      .post('/api/products/import')
      .set('Origin', 'http://localhost:5173')
      .set('Content-Type', 'text/csv')
      .send(importCsv);

    expect(importRes.status).toBe(201);
    expect(importRes.body).toMatchObject({ inserted: 1, updated: 1, total: 2, errors: [] });

    const updated = await agent.get(`/api/products/${existing.body.id}`);
    expect(updated.status).toBe(200);
    expect(updated.body.product).toMatchObject({ name: 'Updated Name', sellingPrice: '3.75', reorderPoint: 5 });

    const list = await agent.get('/api/products?includeInactive=true');
    expect(list.body.items).toHaveLength(2);
    const imported = list.body.items.find((p: { sku: string }) => p.sku === 'CSV-02');
    expect(imported).toMatchObject({ name: 'New Product', active: false, supplierName: 'New Supplier' });

    const suppliers = await agent.get('/api/suppliers');
    expect(suppliers.body.items).toHaveLength(1);
    expect(suppliers.body.items[0]).toMatchObject({ name: 'New Supplier', leadTimeDays: 9 });
  });

  it('rejects invalid rows with 422 and does not write anything', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const badCsv = [
      csvHeaders,
      'BAD-01,Bad Product,not-money,10.00,1,,7,true',
      'BAD-02,Good Product,2.00,5.00,1,,7,true',
    ].join('\n');

    const res = await agent
      .post('/api/products/import')
      .set('Origin', 'http://localhost:5173')
      .set('Content-Type', 'text/csv')
      .send(badCsv);

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('csv_validation_failed');
    expect(res.body.error.details.errors).toEqual([{ row: 2, error: expect.stringContaining('Invalid costPrice') }]);

    const list = await agent.get('/api/products');
    expect(list.body.items).toHaveLength(0);
  });

  it('rejects CSVs missing required columns', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const res = await agent
      .post('/api/products/import')
      .set('Origin', 'http://localhost:5173')
      .set('Content-Type', 'text/csv')
      .send('sku,name\nONLY-01,Only Two Columns\n');

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('csv_missing_columns');
  });

  it('neutralises spreadsheet formulas and forces a download on export', async () => {
    const agent = await registerOrg(app, 'Acme', 'owner@acme.test');

    const formulaProduct = await agent
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({
        sku: 'EVIL-01',
        name: "=HYPERLINK('http://x.test','click')",
        costPrice: '1.00',
        sellingPrice: '2.00',
        reorderPoint: 0,
      });
    expect(formulaProduct.status).toBe(201);

    const supplier = await agent
      .post('/api/suppliers')
      .set('Origin', 'http://localhost:5173')
      .send({ name: '@SUM(1+1)' });
    expect(supplier.status).toBe(201);

    const withSupplier = await agent
      .post('/api/products')
      .set('Origin', 'http://localhost:5173')
      .send({
        sku: 'EVIL-02',
        name: 'Normal name',
        costPrice: '1.00',
        sellingPrice: '2.00',
        reorderPoint: 0,
        supplierId: supplier.body.id,
      });
    expect(withSupplier.status).toBe(201);

    const res = await agent.get('/api/products/export.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain('products.csv');

    // Formula-leading text is prefixed so Excel/Sheets treats it as text.
    expect(res.text).toContain("'=HYPERLINK");
    expect(res.text).toContain("'@SUM(1+1)");
    // Ordinary values are exported unchanged.
    expect(res.text).toContain('Normal name');
  });
});
