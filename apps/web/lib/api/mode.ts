/**
 * Mock switch. NEXT_PUBLIC_USE_MOCKS=1 runs the frontend on lib/api/mock.ts.
 * Next.js inlines this at build time, so it must stay this exact expression.
 */
export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "1";
