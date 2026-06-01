import { NextResponse } from "next/server";
import {
  hasProjectStorage,
  listSparkProjects,
} from "@/lib/project-store";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email")?.trim();

    if (!email) {
      return NextResponse.json({
        projects: [],
        storageEnabled: hasProjectStorage(),
      });
    }

    const history = await listSparkProjects(email);
    return NextResponse.json(history);
  } catch (error) {
    console.error("Error loading project history:", error);

    return NextResponse.json({
      projects: [],
      storageEnabled: hasProjectStorage(),
    });
  }
}
