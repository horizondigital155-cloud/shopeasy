require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

(async () => {
  const { data, error } = await db.from('products').select('category,mrp,price');
  if (error) throw error;

  const counts = {};
  for (const p of data) {
    const c = p.category || '(EMPTY CATEGORY)';
    if (!counts[c]) counts[c] = { total: 0, discounted: 0 };
    counts[c].total++;
    if (Number(p.mrp) > Number(p.price)) counts[c].discounted++;
  }

  console.log('TOTAL PRODUCTS:', data.length);
  console.table(Object.entries(counts).map(([category, v]) => ({
    category, total: v.total, discounted: v.discounted
  })));
})().catch(e => { console.error(e.message); process.exit(1); });
