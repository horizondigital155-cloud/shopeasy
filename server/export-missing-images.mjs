import 'dotenv/config';
import { supabase } from './supabase.js';
import fs from 'node:fs';

const { data, error } = await supabase
  .from('products')
  .select('id,name,category,unit,price,image')
  .or('image.is.null,image.eq.');

if (error) throw error;

fs.writeFileSync(
  './missing-product-images.json',
  JSON.stringify(data, null, 2),
  'utf8'
);

console.log('Missing products:', data.length);
console.log('Saved:', './missing-product-images.json');
console.log('\nFirst 30 products:');
console.table(data.slice(0, 30).map(p => ({
  id: p.id,
  name: p.name,
  category: p.category,
  unit: p.unit
})));
