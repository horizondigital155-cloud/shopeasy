
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const Database = require("better-sqlite3");
const { createClient } = require("@supabase/supabase-js");

const backupPath = path.join(
    __dirname,
    "../ShopEasy-SAFE-BACKUP/data-consistent.db"
);

const expected = {
    products: 317,
    imported_products: 1000,
    users: 4,
    riders: 1,
    orders: 20,
    email_otps: 2,
    product_images: 0,
    rider_locations: 1,
    rider_earnings: 4,
    service_requests: 2,
    service_settings: 1
};

const tables = Object.keys(expected);
const BATCH_SIZE = 100;

async function main() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key || !url.includes("qkourqzfbudotzhdrpvx")) {
        throw new Error("Supabase credentials or project URL invalid.");
    }

    const db = new Database(backupPath, {
        readonly: true,
        fileMustExist: true
    });

    const supabase = createClient(url, key, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    });

    try {
        console.log("\nSTEP 1: Checking SQLite backup...");

        for (const table of tables) {
            const count = db.prepare(
                `SELECT COUNT(*) AS total FROM "${table}"`
            ).get().total;

            if (count !== expected[table]) {
                throw new Error(
                    `${table}: Expected ${expected[table]}, found ${count}`
                );
            }
        }

        console.log("SQLite backup verified: 1,352 records.");

        console.log("\nSTEP 2: Checking Supabase tables...");

        for (const table of tables) {
            const { count, error } = await supabase
                .from(table)
                .select("*", { count: "exact", head: true });

            if (error) {
                throw new Error(`${table}: ${error.message}`);
            }

            if (count !== 0) {
                throw new Error(
                    `${table} is not empty (${count} records). Migration stopped.`
                );
            }
        }

        console.log("All 11 destination tables are empty.");

        console.log("\nSTEP 3: Starting migration...");

        for (const table of tables) {
            const rows = db.prepare(
                `SELECT * FROM "${table}"`
            ).all();

            console.log(`\nImporting ${table}: ${rows.length} records`);

            for (let i = 0; i < rows.length; i += BATCH_SIZE) {
                const batch = rows.slice(i, i + BATCH_SIZE);

                const { error } = await supabase
                    .from(table)
                    .insert(batch);

                if (error) {
                    throw new Error(
                        `${table}, batch ${i}: ${error.message}`
                    );
                }

                console.log(
                    `${table}: ${Math.min(i + batch.length, rows.length)}/${rows.length}`
                );
            }
        }

        console.log("\nSTEP 4: Verifying imported records...");

        let total = 0;

        for (const table of tables) {
            const { count, error } = await supabase
                .from(table)
                .select("*", { count: "exact", head: true });

            if (error) {
                throw new Error(`${table} verification: ${error.message}`);
            }

            console.log(`${table}: ${count}/${expected[table]}`);

            if (count !== expected[table]) {
                throw new Error(`${table}: Record count mismatch!`);
            }

            total += count;
        }

        if (total !== 1352) {
            throw new Error(`Total mismatch: ${total}`);
        }

        console.log("\nMIGRATION SUCCESSFUL");
        console.log("Total verified records:", total);
        console.log("Original SQLite backup was not modified.");

    } finally {
        db.close();
    }
}

main().catch(error => {
    console.error("\nMIGRATION STOPPED:", error.message);
    process.exitCode = 1;
});
