import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Elsa Line OA",
  description: "Elsa - เลขาส่วนตัวของพรรณราย คลินิก",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
