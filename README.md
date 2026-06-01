# Spark Deploy - Full Stack

This app is the full-stack version of Spark Deploy. It keeps the same prompt -> preview -> deploy flow, and now uses Supabase for login plus optional project persistence.

The `web` app is not changed by this update.

## What this app does

- Lets a user sign up or log in with Supabase Auth.
- Accepts a natural-language prompt and sends it to Gemini.
- Generates a full-stack app response with `frontend` and `backend` code.
- Builds an instant CodeSandbox preview.
- Deploys the generated app to Vercel.
- Stores generated projects in Supabase when storage is configured.

## Flow

1. Sign in on the landing screen.
2. Enter a prompt.
3. Generate a preview.
4. Review the preview in the right panel.
5. Deploy the app to Vercel.
6. Revisit saved projects from the recent projects panel.

## Environment Variables

Create a `.env.local` file with:

```bash
GEMINI_API_KEY=
VERCEL_TOKEN=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` now power both the login flow and the project history storage.

## Supabase Setup

Run the SQL in [supabase/schema.sql](./supabase/schema.sql) to create the storage table.

The table name is `spark_projects`.
The auth flow uses the Supabase Auth admin and token endpoints, so no extra public auth key is required for this repo.

## Local Development

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## Notes

- The preview flow still uses CodeSandbox.
- The deploy flow still uses Vercel.
- Supabase is used for login, project persistence, and history.
- The `web` app remains untouched.
