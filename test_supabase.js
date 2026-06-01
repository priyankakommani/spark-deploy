/* eslint-disable @typescript-eslint/no-require-imports */
const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  console.log("Checking if table spark_projects exists...");
  const { data, error } = await supabase.from("spark_projects").select("id").limit(1);
  if (error) {
    console.error("Error selecting from spark_projects:", error);
    return;
  }
  console.log("Select succeeded. Data:", data);
  
  console.log("Attempting test insert...");
  const { data: insertData, error: insertError } = await supabase.from("spark_projects").insert({
    email: "test@example.com",
    prompt: "Test prompt",
    generated_code: "Test code",
    preview_url: "http://example.com",
    deploy_url: null,
    status: "generated"
  }).select();
  
  if (insertError) {
    console.error("Error inserting into spark_projects:", insertError);
  } else {
    console.log("Insert succeeded. Data:", insertData);
  }
}

test();
