import { NextResponse } from "next/server";
import {
  hasProjectStorage,
  updateSparkProjectRecord,
} from "@/lib/project-store";

export async function POST(req: Request) {
  try {
    const { code, projectId } = await req.json();
    const generatedJson = JSON.parse(code);

    if (!process.env.VERCEL_TOKEN) {
      return NextResponse.json(
        { error: "Vercel API Token is missing. Please add VERCEL_TOKEN to your .env.local file to deploy." },
        { status: 401 }
      );
    }

    const vercelPayload = {
      name: `fullstack-app-${Date.now().toString().slice(-6)}`,
      target: "production",
      projectSettings: { framework: "nextjs" },
      files: [
        {
          file: "package.json",
          data: JSON.stringify({
            name: "ai-generated-nextjs-app",
            version: "1.0.0",
            scripts: { build: "next build" },
            dependencies: { next: "14.2.0", react: "^18.2.0", "react-dom": "^18.2.0", "lucide-react": "latest", "typescript": "latest", "@types/react": "latest", "@types/node": "latest" }
          })
        },
        {
          file: "next.config.js",
          data: `module.exports = { typescript: { ignoreBuildErrors: true }, eslint: { ignoreDuringBuilds: true } }`
        },
        {
          file: "tsconfig.json",
          data: `{\n  "compilerOptions": {\n    "target": "es5",\n    "lib": ["dom", "dom.iterable", "esnext"],\n    "allowJs": true,\n    "skipLibCheck": true,\n    "strict": false,\n    "forceConsistentCasingInFileNames": true,\n    "noEmit": true,\n    "esModuleInterop": true,\n    "module": "esnext",\n    "moduleResolution": "node",\n    "resolveJsonModule": true,\n    "isolatedModules": true,\n    "jsx": "preserve",\n    "incremental": true\n  },\n  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],\n  "exclude": ["node_modules"]\n}`
        },
        { 
          file: "pages/_document.tsx", 
          data: `import { Html, Head, Main, NextScript } from 'next/document'; export default function Document() { return (<Html><Head><script src="https://cdn.tailwindcss.com"></script></Head><body><Main /><NextScript /></body></Html>); }` 
        },
        { file: "pages/index.tsx", data: generatedJson.frontend },
        { file: "pages/api/data.ts", data: generatedJson.backend }
      ]
    };

    const vercelRes = await fetch("https://api.vercel.com/v13/deployments", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.VERCEL_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(vercelPayload)
    });

    const vercelData = await vercelRes.json();

    if (!vercelRes.ok) {
      return NextResponse.json({ error: "Failed to deploy to Vercel. Make sure your token is valid." }, { status: 500 });
    }

    const finalUrl = vercelData.alias && vercelData.alias.length > 0 
      ? `https://${vercelData.alias[0]}` 
      : `https://${vercelData.url}`;

    if (typeof projectId === "string" && projectId && hasProjectStorage()) {
      const saved = await updateSparkProjectRecord(projectId, {
        deploy_url: finalUrl,
        status: "deployed",
      });

      if (!saved) {
        console.warn("Deploy completed, but project history could not be updated.");
      }
    }

    return NextResponse.json({ url: finalUrl });

  } catch (error) {
    console.error("Deploy Error:", error);
    return NextResponse.json({ error: "Failed to deploy" }, { status: 500 });
  }
}
