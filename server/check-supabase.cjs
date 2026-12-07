
require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const { createClient } = require("@supabase/supabase-js");

async function main() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
        throw new Error("Supabase credentials missing in server/.env");
    }

    if (!url.includes("qkourqzfbudotzhdrpvx")) {
        throw new Error("Wrong Supabase project URL");
    }

    console.log("Supabase URL: Verified");
    console.log("Secret key: Loaded (hidden)");

    const supabase = createClient(url, key, {
        auth: { persistSession: false }
    });

    const tables = [
        "email_otps",
        "imported_products",
        "orders",
        "product_images",
        "products",
        "rider_earnings",
        "rider_locations",
        "riders",
        "service_requests",
        "service_settings",
        "users"
    ];

    for (const table of tables) {
        const { count, error } = await supabase
            .from(table)
            .select("*", { count: "exact", head: true });

        if (!error) {
            console.log(`${table}: EXISTS | ${count} records`);
        } else if (error.code === "PGRST205" || error.code === "42P01") {
            console.log(`${table}: NOT FOUND`);
        } else {
            console.log(`${table}: ERROR | ${error.message}`);
        }
    }

    console.log("\nREAD-ONLY CHECK COMPLETE");
}

main().catch(error => {
    console.error("CONNECTION FAILED:", error.message);
    process.exitCode = 1;
});

