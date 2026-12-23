// Creates the private Supabase Storage bucket for report images.
// Needs SUPABASE_URL and SUPABASE_SECRET_KEY. Safe to run again.
const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY first.");
  process.exit(1);
}
const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
const id = "report-images";
const found = await fetch(`${url}/storage/v1/bucket/${id}`, { headers });
if (found.ok) {
  const b = await found.json();
  console.log(`Bucket ${id} already exists (public: ${b.public}).`);
  if (b.public) process.exitCode = 1;
} else {
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers,
    body: JSON.stringify({ id, name: id, public: false, file_size_limit: 5 * 1024 * 1024, allowed_mime_types: ["image/webp"] }),
  });
  console.log(res.ok ? `Created private bucket ${id}.` : `Failed: ${res.status} ${await res.text()}`);
  if (!res.ok) process.exitCode = 1;
}
