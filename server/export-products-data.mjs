import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: path.join(process.cwd(), ".env") });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const out = path.resolve("../PRODUCTS-317-BACKUP");
fs.mkdirSync(out, { recursive: true });

const all = [];

for (let i = 0; i < 317; i += 100) {
  const { data, error } = await supabase
    .from("products")
    .select("id,category,name,unit,price,image,created,updated,mrp")
    .order("id", { ascending: true })
    .range(i, Math.min(i + 99, 316));

  if (error) throw error;
  all.push(...data);
  console.log("Products exported:", all.length);
}

if (all.length !== 317) {
  throw new Error("Expected 317 products, found " + all.length);
}

fs.writeFileSync(
  path.join(out, "products-317.json"),
  JSON.stringify(all, null, 2)
);

fs.writeFileSync(
  path.join(out, "image-urls.json"),
  JSON.stringify(
    all.map(p => ({ id: p.id, name: p.name, image: p.image || "" })),
    null,
    2
  )
);

const fields = ["id","category","name","unit","price","mrp","image","created","updated"];
const quote = v => '"' + String(v ?? "").replace(/"/g, '""') + '"';

const csv = [
  fields.join(","),
  ...all.map(p => fields.map(k => quote(p[k])).join(","))
].join("\r\n");

fs.writeFileSync(
  path.join(out, "products-317.csv"),
  "\uFEFF" + csv
);

console.log("SUCCESS: 317 PRODUCTS EXPORTED");
console.log("Image URLs:", all.filter(p => p.image).length);
console.log("Output:", out);
