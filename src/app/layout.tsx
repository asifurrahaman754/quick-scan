import type { Metadata, Viewport } from "next";
import { BASE_PATH } from "@/constants/ocr-assets";
import "./globals.css";

export const metadata: Metadata = {
  title: "Question Scanner",
  description: "Scan textbook questions, extract the text on your device, and research the answers.",
  applicationName: "Question Scanner",
  appleWebApp: { capable: true, title: "Question Scanner", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: `${BASE_PATH}/icons/icon.svg`, type: "image/svg+xml" },
      { url: `${BASE_PATH}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
    ],
    apple: `${BASE_PATH}/icons/apple-touch-icon.png`,
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4f5f4",
};

// Runs before first paint: applies the saved theme without a flash, and keeps the
// install event, which can fire before React has hydrated.
const bootScript = `
try{if(JSON.parse(localStorage.getItem("question-scanner:settings")||"{}").theme==="dark")document.documentElement.classList.add("dark")}catch(e){}
addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__qsInstall=e;dispatchEvent(new Event("qs-install-change"))});
addEventListener("appinstalled",function(){window.__qsInstall=null;dispatchEvent(new Event("qs-install-change"))});
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
