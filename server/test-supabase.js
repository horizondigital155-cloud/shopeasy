import { supabase } from './supabase.js';

const tables = [
  'users',
  'products',
  'product_images',
  'orders',
  'riders',
  'rider_locations',
  'rider_earnings',
  'email_otps',
  'imported_products',
  'service_requests',
  'service_settings'
];

console.log('\n===== SHOPEASY SUPABASE DATABASE TEST =====\n');

let failed = false;

for (const table of tables) {
  const { count, error } = await supabase
    .from(table)
    .select('*', { count: 'exact', head: true });

  if (error) {
    failed = true;
    console.log(`FAILED: ${table} - ${error.message}`);
  } else {
    console.log(`OK: ${table} - ${count} records`);
  }
}

console.log('\n==========================================');

if (failed) {
  console.log('RESULT: DATABASE CHECK FAILED');
  process.exitCode = 1;
} else {
  console.log('RESULT: ALL 11 TABLES CONNECTED');
}