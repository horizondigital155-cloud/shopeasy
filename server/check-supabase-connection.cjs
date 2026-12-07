require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

const { createClient } = require("@supabase/supabase-js");

async function main() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
        throw new Error("Supabase URL or Secret Key missing in server/.env");
    }

    if (!url.includes("xxzttpvhkbhmomyfhppd")) {
        throw new Error("Wrong Supabase project URL. Expected LokeshChopra's Project.");
    }

    if (key.length < 30) {
        throw new Error("Supabase key looks incomplete.");
    }

    console.log("\nSUPABASE CONFIGURATION");
    console.log("Project URL: VERIFIED");
    console.log("Secret key: PRESENT (value hidden)");

    const supabase = createClient(url, key, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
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

    console.log("\nCHECKING EXISTING TABLES (READ ONLY)\n");

    let found = 0;

    for (const table of tables) {
        const { count, error } = await supabase
            .from(table)
            .select("*", { count: "exact", head: true });

        if (!error) {
            console.log(`${table}: EXISTS | Records: ${count ?? 0}`);
            found++;
        } else if (
            error.code === "PGRST205" ||
            error.code === "42P01"
        ) {
            console.log(`${table}: NOT FOUND`);
        } else {
            console.log(`${table}: CHECK ERROR (${error.code || "unknown"})`);
            console.log(error.message);
        }
    }

    console.log("\n--------------------------------");
    console.log("Existing ShopEasy tables:", found, "of", tables.length);
    console.log("READ-ONLY CHECK COMPLETE");
}

main().catch(error => {
    console.error("\nCONNECTION CHECK FAILED:", error.message);
    process.exitCode = 1;
});