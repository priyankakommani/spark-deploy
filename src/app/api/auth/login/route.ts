import { NextResponse } from "next/server";
import { signInWithPassword } from "@/lib/supabase-auth-server";

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !String(email).trim() || !password || !String(password).trim()) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const session = await signInWithPassword({
      email: String(email).trim(),
      password: String(password),
    });

    return NextResponse.json({ session });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to sign in with Supabase.";

    return NextResponse.json({ error: message }, { status: 401 });
  }
}
