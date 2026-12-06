/**
 * @file secure-easy/app/(admin)/api/admin/vendor/trigger-live-sync/route.ts
 * @description Dispatches the GitHub Actions Playwright Live Browser Sync workflow
 * (vendor-live-sync.yml) so Manual Sync triggers from the Admin UI fetch real-time
 * MegaCompuWorld prices without Cloudflare bot-challenge failures.
 */

import { NextResponse } from "next/server";
import { cleanEnvVar } from "@/lib/env-utils";

export async function POST() {
  try {
    const ghToken = cleanEnvVar(process.env.GITHUB_ACTIONS_TOKEN || process.env.GITHUB_TOKEN);
    const repo = cleanEnvVar(process.env.GITHUB_REPOSITORY) || "vikasakankshasharma-jpg/team-cctv-platform";
    const workflowId = "vendor-live-sync.yml";

    if (!ghToken) {
      return NextResponse.json({
        success: false,
        dispatched: false,
        requires_local_or_gh_token: true,
        message:
          "Serverless Vercel cannot bypass MegaCompuWorld Cloudflare directly, and GITHUB_ACTIONS_TOKEN is not set. Run `npm run vendor:live-sync` locally or configure GITHUB_ACTIONS_TOKEN to trigger GitHub Playwright from the Admin UI.",
      });
    }

    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/${workflowId}/dispatches`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${ghToken}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: "master",
          inputs: { is_manual: "true" },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        {
          success: false,
          dispatched: false,
          message: `GitHub Actions dispatch failed (${res.status}): ${errText}`,
        },
        { status: res.status }
      );
    }

    return NextResponse.json({
      success: true,
      dispatched: true,
      message:
        "Live Browser Sync workflow dispatched on GitHub Actions! Real-time MegaCompuWorld prices will appear in Execution History in ~1-2 minutes.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, dispatched: false, error: err.message },
      { status: 500 }
    );
  }
}
