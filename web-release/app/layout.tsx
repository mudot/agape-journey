import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Sela — Devocionais",
  description: "Sua pausa diária com Deus, com reflexões e estudos bíblicos."
};
export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
