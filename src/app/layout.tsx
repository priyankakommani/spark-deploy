import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Spark Deploy | Full-Stack AI Generator",
  description:
    "Generate, preview, sign in, persist, and deploy full-stack apps with Gemini, CodeSandbox, Vercel, and Supabase.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-950 text-white">
        {children}
      </body>
    </html>
  );
}
