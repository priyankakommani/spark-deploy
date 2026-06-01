import { NextResponse } from "next/server";
import { refreshSupabaseSession } from "@/lib/supabase-auth-server";

export async function POST(req: Request) {
  try {
    const { refreshToken } = await req.json();

    if (!refreshToken || !String(refreshToken).trim()) {
      return NextResponse.json(
        { error: "Refresh token is required." },
        { status: 400 }
      );
    }

    const session = await refreshSupabaseSession(String(refreshToken).trim());

    return NextResponse.json({ session });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to refresh Supabase session.";

    return NextResponse.json({ error: message }, { status: 401 });
  }
}
