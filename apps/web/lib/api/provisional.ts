/**
 * PROVISIONAL response shapes.
 *
 * docs/api-examples.md has no example yet for these routes, and the shared schemas
 * do not define their responses. These stand-ins let the screens be built on mock data.
 * Each one is listed in PART_A_HANDOFF.md as a [for A] request. When Advait publishes
 * the real shape, change it here and in the mock adapter only: screens read these
 * types through lib/api/client.ts and never depend on how they are produced.
 *
 * POST /api/v1/plan/preview is documented now (request A1), so its types live in types.ts.
 */

/** Response of POST /api/v1/runs. Section 7 says it "Returns run_id". PROVISIONAL: request A2. */
export interface StartRunResponse {
  run_id: string;
}
