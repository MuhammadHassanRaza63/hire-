import "./globals.css";

export const metadata = {
  title: "HirePlus - AI interviews for hiring teams",
  description: "Upload a CV and a job description. HirePlus runs the first screen as a spoken AI interview and sends you a scored report.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
