import { NextResponse } from "next/server";
import { createSupabaseAuthUser } from "@/lib/supabase-auth-server";

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !String(email).trim() || !password || !String(password).trim()) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    await createSupabaseAuthUser({
      email: String(email).trim(),
      password: String(password),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create account.";
    const status = message.toLowerCase().includes("already") ? 409 : 500;

    return NextResponse.json({ error: message }, { status });
  }
}
