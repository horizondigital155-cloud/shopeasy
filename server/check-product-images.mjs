import 'dotenv/config';
import { supabase } from './supabase.js';

const { data, error } = await supabase
  .from('products')
  .select('id,name,category,image')
  .order('category');

if (error) throw error;

const groups = {};

for (const p of data || []) {
  const category = p.category || 'Uncategorized';
  if (!groups[category]) groups[category] = { total: 0, missing: 0, present: 0 };

  groups[category].total++;
  if (!p.image || !/^https?:\/\//i.test(p.image)) {
    groups[category].missing++;
  } else {
    groups[category].present++;
  }
}

console.log('===== IMAGE STATUS BY CATEGORY =====');
console.table(Object.entries(groups).map(([category, v]) => ({
  category, ...v
})));

console.log('===== TOTAL =====');
console.log({
  total: data.length,
  missing: data.filter(p => !p.image || !/^https?:\/\//i.test(p.image)).length,
  present: data.filter(p => p.image && /^https?:\/\//i.test(p.image)).length
});
