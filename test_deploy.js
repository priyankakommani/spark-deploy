async function testVercelDeploy() {
  const token = process.env.VERCEL_TOKEN;

  if (!token) {
    console.error("Missing VERCEL_TOKEN");
    return;
  }

  const vercelPayload = {
    name: "spark-deploy",
    projectSettings: { framework: "vite" },
    files: [
      {
        file: "package.json",
        data: JSON.stringify({
          name: "ai-generated-app",
          version: "1.0.0",
          scripts: { build: "vite build" },
          dependencies: { react: "^18.2.0", "react-dom": "^18.2.0", "lucide-react": "latest" },
          devDependencies: { vite: "^5.0.0", "@vitejs/plugin-react": "^4.2.0" }
        })
      },
      { file: "vite.config.js", data: `import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\nexport default defineConfig({ plugins: [react()] });` },
      { file: "index.html", data: `<!DOCTYPE html><html lang="en"><head><script src="https://cdn.tailwindcss.com"></script></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>` },
      { file: "src/main.jsx", data: `import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App.jsx';\nReactDOM.createRoot(document.getElementById('root')).render(<App />);` },
      { file: "src/App.jsx", data: "export default function App() { return <h1>Hello Deploy Test</h1>; }" }
    ]
  };

  try {
    const vercelRes = await fetch("https://api.vercel.com/v13/deployments", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(vercelPayload)
    });

    const vercelData = await vercelRes.json();
    console.log("Status:", vercelRes.status);
    console.log("Response:", vercelData);
  } catch (err) {
    console.error(err);
  }
}
testVercelDeploy();
