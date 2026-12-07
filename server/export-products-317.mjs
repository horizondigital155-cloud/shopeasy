import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: path.join(process.cwd(), ".env") });

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) throw new Error("Supabase environment configuration missing.");

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const output = path.resolve(process.cwd(), "../PRODUCTS-317-BACKUP");
const imageDir = path.join(output, "images");
fs.mkdirSync(imageDir, { recursive: true });

const products = [];
for (let start = 0; ; start += 500) {
  const { data, error } = await supabase
    .from("products")
    .select("id,category,name,unit,price,image,created,updated,mrp")
    .order("id", { ascending: true })
    .range(start, start + 499);

  if (error) throw new Error("Products read failed: " + error.message);
  products.push(...(data || []));
  if (!data || data.length < 500) break;
}

if (products.length !== 317) {
  throw new Error(`Safety check failed: expected 317 products, found ${products.length}. No backup ZIP created.`);
}

fs.writeFileSync(
  path.join(output, "products-317.json"),
  JSON.stringify(products, null, 2),
  "utf8"
);

const csvCell = value => {
  const s = value == null ? "" : String(value);
  return '"' + s.replaceAll('"', '""') + '"';
};
const fields = ["id","category","name","unit","price","mrp","image","created","updated"];
const csv = [
  fields.join(","),
  ...products.map(p => fields.map(k => csvCell(p[k])).join(","))
].join("\r\n");
fs.writeFileSync(path.join(output, "products-317.csv"), "\uFEFF" + csv, "utf8");

const manifest = [];
let downloaded = 0;
let failed = 0;

for (let i = 0; i < products.length; i += 6) {
  const batch = products.slice(i, i + 6);
  await Promise.all(batch.map(async p => {
    const original = String(p.image || "").trim();
    const item = {
      id: p.id,
      name: p.name,
      originalImageUrl: original,
      localImage: null,
      status: "no_image_url"
    };

    if (!original) {
      manifest.push(item);
      return;
    }

    try {
      const parsed = new URL(original);
      if (!["https:", "http:"].includes(parsed.protocol)) {
        throw new Error("Unsupported image URL protocol");
      }

      const response = await fetch(parsed, {
        signal: AbortSignal.timeout(25000),
        headers: { "User-Agent": "ShopEasy-Product-Backup/1.0" }
      });

      if (!response.ok) throw new Error("HTTP " + response.status);

      const contentType = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
      const extMap = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
        "image/avif": ".avif",
        "image/svg+xml": ".svg"
      };
      const ext = extMap[contentType];
      if (!ext) throw new Error("Not a supported image response: " + contentType);

      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || bytes.length > 15 * 1024 * 1024) {
        throw new Error("Image empty or larger than 15 MB");
      }

      const safeId = String(p.id).replace(/[^a-zA-Z0-9_-]/g, "_");
      const filename = safeId + ext;
      fs.writeFileSync(path.join(imageDir, filename), bytes);

      item.localImage = "images/" + filename;
      item.status = "downloaded";
      downloaded++;
    } catch (err) {
      item.status = "download_failed";
      item.error = err.message;
      failed++;
    }

    manifest.push(item);
  }));
}

manifest.sort((a, b) => String(a.id).localeCompare(String(b.id)));
fs.writeFileSync(
  path.join(output, "image-manifest.json"),
  JSON.stringify(manifest, null, 2),
  "utf8"
);

const report = {
  expectedProducts: 317,
  exportedProducts: products.length,
  imageUrlsPresent: manifest.filter(x => x.originalImageUrl).length,
  imagesDownloaded: downloaded,
  imagesNotDownloaded: failed,
  productsWithoutImageUrl: manifest.filter(x => !x.originalImageUrl).length,
  databaseModified: false
};
fs.writeFileSync(path.join(output, "BACKUP-REPORT.json"), JSON.stringify(report, null, 2));

console.log("\nPRODUCT BACKUP REPORT");
console.log(JSON.stringify(report, null, 2));
console.log("\nBackup folder:", output);
