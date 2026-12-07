require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const normalize = value =>
  String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

async function main() {
  const { data: imported, error: importError } = await supabase
    .from("imported_products")
    .select("name,category,unit,price,price_type,image_search_url,product_search_url");

  if (importError) throw importError;

  const { data: live, error: liveError } = await supabase
    .from("products")
    .select("id,name,category,unit,price,image,mrp");

  if (liveError) throw liveError;

  const liveNames = new Set((live || []).map(p => normalize(p.name)));
  const seen = new Set();
  const newProducts = [];
  const alreadyExists = [];
  const duplicateInImport = [];
  const invalid = [];

  for (const p of imported || []) {
    const key = normalize(p.name);

    if (!key || !p.category || !p.unit || !Number.isSafeInteger(Number(p.price)) || Number(p.price) < 1) {
      invalid.push(p.name || "(blank name)");
      continue;
    }

    if (seen.has(key)) {
      duplicateInImport.push(p.name);
      continue;
    }

    seen.add(key);

    if (liveNames.has(key)) {
      alreadyExists.push(p.name);
    } else {
      newProducts.push(p);
    }
  }

  console.log("\n========== SHOP EASY IMPORT DRY RUN ==========");
  console.log("Imported table records:", imported.length);
  console.log("Current live products:", live.length);
  console.log("New products eligible:", newProducts.length);
  console.log("Already in live catalog:", alreadyExists.length);
  console.log("Duplicate names inside import:", duplicateInImport.length);
  console.log("Invalid records:", invalid.length);

  console.log("\n===== NEW PRODUCTS BY CATEGORY =====");
  const categories = {};
  for (const p of newProducts) {
    categories[p.category] = (categories[p.category] || 0) + 1;
  }
  console.table(categories);

  console.log("\n===== FIRST 15 NEW PRODUCTS =====");
  console.table(newProducts.slice(0, 15).map(p => ({
    name: p.name,
    category: p.category,
    unit: p.unit,
    price: p.price,
    price_type: p.price_type
  })));

  console.log("\n===== IMPORTANT =====");
  console.log("DRY RUN ONLY. No database records were changed.");
  console.log("Images will NOT be imported from Google search URLs.");
}

main().catch(error => {
  console.error("\nDRY RUN FAILED:", error.message);
  process.exitCode = 1;
});
