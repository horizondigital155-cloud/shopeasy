require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

async function inspect(table) {
  console.log("\n===== " + table + " =====");

  const { data, error } = await supabase
    .from(table)
    .select("*")
    .limit(3);

  if (error) {
    console.log("ERROR:", error.message);
    return;
  }

  console.log("Columns:", data.length ? Object.keys(data[0]).join(", ") : "No rows");
  console.log("Sample rows:");
  for (const row of data || []) {
    const safe = { ...row };
    for (const key of Object.keys(safe)) {
      if (/image|photo|url/i.test(key) && typeof safe[key] === "string" && safe[key].length > 100) {
        safe[key] = safe[key].slice(0, 100) + "...";
      }
    }
    console.log(JSON.stringify(safe));
  }
}

async function main() {
  await inspect("imported_products");
  await inspect("products");
}

main().catch(e => {
  console.error("Inspection failed:", e.message);
  process.exitCode = 1;
});
