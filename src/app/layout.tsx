import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MiniLang++ Compiler — CS3045 Compiler Construction CCP",
  description:
    "Interactive front-end compiler for MiniLang++: lexical analyzer, recursive-descent parser building an AST, scoped symbol tables with full type checking, and three-address code generation.",
  keywords: [
    "compiler",
    "MiniLang",
    "lexical analysis",
    "parser",
    "AST",
    "semantic analysis",
    "symbol table",
    "three-address code",
    "compiler construction",
  ],
  authors: [{ name: "CS3045 — Compiler Construction" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "MiniLang++ Compiler Front-End",
    description:
      "Lexical, syntax, semantic analysis and TAC generation for a simplified imperative language.",
    siteName: "MiniLang++ Compiler",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
