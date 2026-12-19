import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('Super Admin SQL RPCs never query payments or financial price columns', () => {
  const sql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/0003_super_admin_portal.sql'),
    'utf-8'
  );
  assert.equal(/\bpayments\b/i.test(sql.replace(/--.*$/gm, '')), false);
  assert.equal(/\bplan_price_snapshot\b/i.test(sql), false);
  assert.equal(/\.price\b/i.test(sql), false);
});

test('Super Admin service types exclude financial and member PII fields', () => {
  const service = fs.readFileSync(
    path.join(ROOT, 'src/services/superAdmin.ts'),
    'utf-8'
  );
  const forbidden = ['revenue', 'profit', 'payment_amount', 'owner_income', 'phone', 'emergency_contact', 'date_of_birth'];
  for (const field of forbidden) {
    assert.equal(
      service.includes(field),
      false,
      `Forbidden field "${field}" found in superAdmin.ts`
    );
  }
});

test('No service-role key is referenced in src/', () => {
  function walk(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  }
  for (const file of walk(path.join(ROOT, 'src'))) {
    const content = fs.readFileSync(file, 'utf-8');
    assert.equal(
      content.includes('SUPABASE_SERVICE_ROLE_KEY'),
      false,
      `Service role key referenced in ${file}`
    );
  }
});
