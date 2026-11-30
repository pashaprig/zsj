import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, checkSession } from '@/modules/auth';
import { AdminSessionBar } from './_components/admin-session-bar';
import '../globals.css';

export const metadata: Metadata = { title: 'Адмінка — ЗСЖ', robots: { index: false } };

/**
 * Admin root layout: Ukrainian-only, outside locale routing (ADR-0006). It shows the session bar
 * for a valid session but guards nothing — every page calls requireAdminPage itself (ADR-0002).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const signedIn = checkSession((await cookies()).get(SESSION_COOKIE_NAME)?.value).kind === 'valid';
  return (
    <html lang="uk">
      <body className="min-h-screen antialiased">
        {signedIn && <AdminSessionBar />}
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
