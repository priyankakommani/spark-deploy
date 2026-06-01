async function testCSB() {
  const codeSandboxPayload = {
    files: {
      "package.json": { 
        content: { 
          dependencies: { next: "14.2.0", react: "18.2.0", "react-dom": "18.2.0", "lucide-react": "latest" },
          scripts: { dev: "next dev" } 
        } 
      },
      "app/layout.tsx": { 
        content: `export default function RootLayout({children}) { return (<html><head></head><body>{children}</body></html>); }` 
      },
      "app/page.tsx": { content: `export default function Page() { return <h1>Next App</h1>; }` },
      "app/api/data/route.ts": { content: `export async function GET() { return Response.json({ status: 'ok' }); }` }
    }
  };

  try {
    const sandboxRes = await fetch("https://codesandbox.io/api/v1/sandboxes/define?json=1", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(codeSandboxPayload)
    });
    const sandboxData = await sandboxRes.json();
    console.log(sandboxData);
  } catch (err) {
    console.error(err);
  }
}
testCSB();
