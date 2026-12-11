import "./globals.css";

export const metadata = {
  title: { default: "Dev Snippets", template: "%s · Dev Snippets" },
  description:
    "Find a developer task, fill in your project details and copy a ready-to-use command.",
  icons: { icon: "/terminal.svg" },
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
