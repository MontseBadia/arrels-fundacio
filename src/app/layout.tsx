import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Arrels Fundació · Guía de Calle Barcelona',
  description:
    'Recursos de acceso directo para personas en situación de calle en Barcelona. #nadiedurmiendoenlacalle',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon-192.svg' },
};

export const viewport: Viewport = {
  themeColor: '#8A2003',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-white text-arrels-ink antialiased">{children}</body>
    </html>
  );
}
