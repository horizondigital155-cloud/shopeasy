/**
 * ShopEasy Excel -> live Supabase products importer
 * Safe behavior: backs up current live products, skips existing/duplicate names,
 * inserts only missing rows. Does not modify orders, cart, payment, delivery,
 * product_images, or imported_products.
 *
 * Run from server folder:
 *   npm install xlsx
 *   node import-shopeasy-excel-products.cjs
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const XLSX = require('xlsx');
const { createClient } = require('@supabase/supabase-js');

const EXCEL_PATH = process.argv[2] || path.join(
  process.env.USERPROFILE || process.env.HOME || '',
  'Downloads',
  'ShopEasy_1000_Unique_Products_Unsplash.xlsx'
);
const BATCH_SIZE = 50;
const UNIT_DEFAULT = '1 pack'; // Workbook has no unit/pack-size column.

const norm = value => String(value ?? '').trim().toLocaleLowerCase('en-IN').replace(/\s+/g, ' ');

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing in server/.env');
  if (!fs.existsSync(EXCEL_PATH)) throw new Error(`Excel file not found: ${EXCEL_PATH}`);

  const workbook = XLSX.readFile(EXCEL_PATH, { cellDates: false });
  const sheet = workbook.Sheets['Products'];
  if (!sheet) throw new Error('Products sheet not found in Excel file.');
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (rows.length !== 1000) {
    throw new Error(`Expected exactly 1000 Excel products, found ${rows.length}. Nothing imported.`);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // Read all current live products before making any changes.
  const { data: existing, error: readError } = await supabase
    .from('products')
    .select('id,category,name,unit,price,image,created,updated,mrp');
  if (readError) throw readError;

  // Backup the current live catalog before any insert.
  const backupDir = path.join(__dirname, 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `products-before-excel-import-${stamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(existing || [], null, 2), 'utf8');

  const existingNames = new Set((existing || []).map(p => norm(p.name)));
  const seenExcelNames = new Set();
  const insertRows = [];
  const invalid = [];
  const duplicatesInExcel = [];
  let skippedExisting = 0;

  for (const row of rows) {
    const name = String(row['Product Name'] || '').trim();
    const category = String(row['Category'] || '').trim();
    const price = Number(row['Suggested Price (INR)']);
    const uniqueNameCheck = String(row['Unique Name Check'] || '').trim().toUpperCase();
    const nameKey = norm(name);

    if (!name || !category || !Number.isSafeInteger(price) || price < 1 || uniqueNameCheck !== 'UNIQUE') {
      invalid.push(name || '(blank product name)');
      continue;
    }
    if (seenExcelNames.has(nameKey)) {
      duplicatesInExcel.push(name);
      continue;
    }
    seenExcelNames.add(nameKey);
    if (existingNames.has(nameKey)) {
      skippedExisting++;
      continue;
    }

    // This workbook has search-page URLs, not direct image files, and has no unit column.
    // Keep image empty instead of saving a non-image search URL as a product photo.
    const now = Date.now();
    insertRows.push({
      id: crypto.randomUUID(),
      name,
      category,
      unit: UNIT_DEFAULT,
      price,
      image: '',
      mrp: 0,
      created: now,
      updated: now
    });
  }

  console.log('\n===== SHOP EASY EXCEL IMPORT PLAN =====');
  console.log('Excel:', EXCEL_PATH);
  console.log('Excel rows:', rows.length);
  console.log('Current live products:', (existing || []).length);
  console.log('New products to insert:', insertRows.length);
  console.log('Already in live catalog (skipped):', skippedExisting);
  console.log('Duplicate names in Excel (skipped):', duplicatesInExcel.length);
  console.log('Invalid rows (skipped):', invalid.length);
  console.log('Backup created:', backupPath);
  console.log('Unit assigned to new products:', UNIT_DEFAULT);
  console.log('Image URLs: left blank (Excel contains Unsplash search pages, not direct image URLs).');
  console.log('\nIMPORTANT: Suggested prices are estimates and must be checked before selling.');

  if (invalid.length) console.log('Invalid examples:', invalid.slice(0, 10));
  if (duplicatesInExcel.length) console.log('Duplicate examples:', duplicatesInExcel.slice(0, 10));

  if (!insertRows.length) {
    console.log('\nNothing new to insert. Existing catalog was not changed.');
    return;
  }

  let inserted = 0;
  for (let i = 0; i < insertRows.length; i += BATCH_SIZE) {
    const batch = insertRows.slice(i, i + BATCH_SIZE);
    const { data, error } = await supabase.from('products').insert(batch).select('id');
    if (error) {
      console.error(`\nIMPORT STOPPED at batch ${Math.floor(i / BATCH_SIZE) + 1}.`);
      console.error('Successfully inserted before this error:', inserted);
      console.error('Error:', error.message);
      console.error('Backup:', backupPath);
      process.exitCode = 1;
      return;
    }
    inserted += (data || []).length;
    console.log(`Inserted ${inserted}/${insertRows.length}`);
  }

  const { count, error: countError } = await supabase
    .from('products').select('*', { count: 'exact', head: true });
  console.log('\n===== IMPORT COMPLETE =====');
  console.log('Successfully inserted:', inserted);
  if (!countError) console.log('Live products total now:', count);
  console.log('Existing products updated/deleted: 0');
  console.log('Backup:', backupPath);
}

main().catch(error => {
  console.error('\nIMPORT FAILED:', error.message || error);
  process.exitCode = 1;
});
