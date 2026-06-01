import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import { createSparkProjectRecord, hasProjectStorage } from "@/lib/project-store";

export async function POST(req: Request) {
  try {
    const { prompt, email } = await req.json();

    if (!prompt || !prompt.trim()) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
    const model = genAI.getGenerativeModel({ 
      model: "gemini-flash-lite-latest",
      generationConfig: { responseMimeType: "application/json" }
    });

    const systemInstruction = `
      You are an expert Full-Stack developer. Write a Next.js App Router application.
      The user will give you a prompt. Build the full app, including the frontend UI and a backend API route.
      
      CRITICAL RULES:
      1. Output ONLY a valid JSON object.
      2. The JSON must have exactly two keys: "frontend" and "backend".
      3. "frontend" must contain the raw React code for 'pages/index.tsx' (use Tailwind CSS, export default function).
      4. "backend" must contain the raw code for 'pages/api/data.ts' (export default function handler(req, res)).
      5. The frontend should call the '/api/data' backend to fetch or save data.
      6. CRITICAL: The preview environment does not have a backend. Your frontend MUST catch fetch errors and use mock data gracefully if the API fails!
    `;

    const result = await model.generateContent(systemInstruction + "\n\nUser Prompt: " + prompt);
    const generatedJson = JSON.parse(result.response.text());
    
    const frontendCode = generatedJson.frontend || "export default function App() { return <div>Error</div>; }";

    // 4. Create an instant preview using CodeSandbox Client-Side React (avoids discontinued Node SSE)
    const codeSandboxPayload = {
      files: {
        "package.json": { content: { dependencies: { react: "18.2.0", "react-dom": "18.2.0", "lucide-react": "latest" }, main: "index.tsx" } },
        "public/index.html": { content: `<!DOCTYPE html><html lang="en"><head><script src="https://cdn.tailwindcss.com"></script></head><body><div id="root"></div></body></html>` },
        "index.tsx": { content: `import React from 'react'; import { createRoot } from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')).render(<App />);` },
        "App.tsx": { content: frontendCode }
      }
    };

    const sandboxRes = await fetch("https://codesandbox.io/api/v1/sandboxes/define?json=1", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(codeSandboxPayload)
    });

    if (!sandboxRes.ok) {
      throw new Error("Failed to create CodeSandbox preview");
    }

    const sandboxData = await sandboxRes.json();
    if (!sandboxData?.sandbox_id) {
      throw new Error("CodeSandbox did not return a sandbox id");
    }

    const previewUrl = `https://codesandbox.io/embed/${sandboxData.sandbox_id}?view=preview&hidenavigation=1&hidedevtools=1`;

    const generatedCode = JSON.stringify(generatedJson);
    const projectId = hasProjectStorage()
      ? await createSparkProjectRecord({
          email: typeof email === "string" && email.trim() ? email.trim() : null,
          prompt: prompt.trim(),
          generatedCode,
          previewUrl,
        })
      : null;
    
    return NextResponse.json({
      previewUrl,
      code: generatedCode,
      projectId,
    });

  } catch (error) {
    console.error("Error generating app:", error);
    return NextResponse.json({ error: "Failed to generate app" }, { status: 500 });
  }
}
