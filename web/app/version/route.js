/**
 * Which version of the site is live. Open pages compare it with the version
 * they were loaded from, and offer a refresh after an update
 * (components/UpdateChecker). Never cached.
 */
export const dynamic = 'force-dynamic';

export function GET() {
    return Response.json(
        { version: process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_BUILD_ID || 'dev' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
}
