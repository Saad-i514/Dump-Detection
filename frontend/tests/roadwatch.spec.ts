import fs from "fs";
import { expect, test, type Page } from "@playwright/test";

const BACKEND_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
  "https://backend-cep-os.vercel.app";

const AUTH_STORAGE_KEY = "roadwatch_auth_session";
const OFFICIAL_EMAIL = process.env.E2E_OFFICIAL_EMAIL || "official@rda.gov.pk";
const OFFICIAL_PASSWORD = process.env.E2E_OFFICIAL_PASSWORD || "Admin@123";

interface SeededSession {
  token: string;
  email: string;
  name: string;
  role: string;
  expiresAt: number;
}

let cachedOfficialSession: SeededSession | null = null;

async function getOfficialSession(): Promise<SeededSession> {
  if (cachedOfficialSession) {
    return cachedOfficialSession;
  }

  const res = await fetch(`${BACKEND_BASE_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: OFFICIAL_EMAIL,
      password: OFFICIAL_PASSWORD,
    }),
  });
  if (!res.ok) {
    throw new Error(`Official API login failed (${res.status})`);
  }

  const data = (await res.json()) as {
    access_token: string;
    user: { email: string; full_name: string; role: string };
  };

  let expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  try {
    const payload = JSON.parse(
      Buffer.from(data.access_token.split(".")[1], "base64url").toString(
        "utf-8",
      ),
    ) as { exp?: number };
    if (typeof payload.exp === "number") {
      expiresAt = payload.exp * 1000;
    }
  } catch {
    // Use default 24h expiry fallback
  }

  cachedOfficialSession = {
    token: data.access_token,
    email: data.user.email,
    name: data.user.full_name,
    role: data.user.role,
    expiresAt,
  };
  return cachedOfficialSession;
}

async function seedOfficialSession(page: Page): Promise<void> {
  const session = await getOfficialSession();
  await page.addInitScript(
    ({ key, value }) => {
      window.localStorage.setItem(key, JSON.stringify(value));
    },
    { key: AUTH_STORAGE_KEY, value: session },
  );
}

const POTHOLE_IMAGE_URL =
  "https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?w=800&fm=jpg&q=80";
const REPAIRED_ROAD_IMAGE_URL =
  "https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=800&fm=jpg&q=80";

async function downloadImageTo(url: string, filePath: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch test image (${response.status}): ${url}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(filePath, buffer);
}

async function deleteTicketByCodeIfPresent(ticketCode: string): Promise<void> {
  const res = await fetch(
    `${BACKEND_BASE_URL}/api/v1/tickets/${encodeURIComponent(ticketCode)}`,
  );
  if (!res.ok) return;
  const ticket = (await res.json()) as { id?: number };
  if (typeof ticket.id === "number") {
    const session = await getOfficialSession();
    await fetch(`${BACKEND_BASE_URL}/api/v1/tickets/${ticket.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.token}` },
    });
  }
}

test.describe.serial("RoadWatch Live End-to-End Suite", () => {
  let createdTicketCode: string | null = null;
  let expectedVerifiedStatusLabel: "Resolved" | "Needs Review" = "Resolved";

  test.afterAll(async () => {
    if (createdTicketCode) {
      try {
        await deleteTicketByCodeIfPresent(createdTicketCode);
      } catch {
        // Best-effort cleanup
      }
    }
  });

  test("Test 1 — Landing Gateway, Health Check & Quick Lookup (/)", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await seedOfficialSession(page);
    await page.goto("/", { waitUntil: "networkidle" });

    // Confirm visible API Online badge in navbar
    const apiOnlineBadge = page
      .locator("text=API Online >> visible=true")
      .first();
    await expect(apiOnlineBadge).toBeVisible({ timeout: 20_000 });

    expect(consoleErrors, "Console errors on landing page").toEqual([]);
    expect(pageErrors, "Uncaught page errors on landing page").toEqual([]);

    // Quick Ticket Lookup for RD-2026-0002
    await page
      .locator('input[aria-label="Ticket code or ID"]')
      .fill("RD-2026-0002");
    await page.getByRole("button", { name: /Track Ticket/i }).click();

    await expect(page).toHaveURL(/\/citizen\?tab=track&q=RD-2026-0002/);
    await expect(page.getByText(/Srinagar \(Kashmir\) Highway/i)).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("In Progress").first()).toBeVisible();
  });

  test("Test 2 — Citizen Real Pothole Image Upload & YOLO Bounding Boxes (/citizen?tab=report)", async ({
    page,
  }, testInfo) => {
    const potholePath = testInfo.outputPath("pothole.jpg");
    await downloadImageTo(POTHOLE_IMAGE_URL, potholePath);

    await seedOfficialSession(page);
    await page.goto("/citizen?tab=report", { waitUntil: "networkidle" });
    await expect(
      page.locator("text=API Online >> visible=true").first(),
    ).toBeVisible({ timeout: 20_000 });

    await page.locator("#damage-image-input").setInputFiles(potholePath);
    await page.locator("#road-name").fill("Playwright Deep E2E Test");
    await page.locator("#reporter-name").fill("Playwright Citizen");
    await page.locator("#latitude").fill("33.6844");
    await page.locator("#longitude").fill("73.0479");

    await page
      .getByRole("button", { name: /Submit & Analyze Damage/i })
      .click();

    await expect(page.getByText("AI Damage Detection Results")).toBeVisible({
      timeout: 50_000,
    });

    // Verify AnnotatedImageViewer renders SVG bounding-box <rect> elements
    const svgOverlay = page.locator(
      'svg[aria-label="AI damage detection bounding boxes"]',
    );
    await expect(svgOverlay).toBeVisible({ timeout: 15_000 });
    const rectCount = await svgOverlay.locator("rect").count();
    expect(rectCount).toBeGreaterThan(0);

    // Capture generated ticket code (RD-YYYY-XXXX)
    const ticketHeading = page
      .locator("text=/RD-\\d{4}-\\d{4}/")
      .first();
    await expect(ticketHeading).toBeVisible();
    const rawText = (await ticketHeading.innerText()).trim();
    const match = rawText.match(/RD-\d{4}-\d{4}/);
    expect(match, `Expected RD-YYYY-XXXX in "${rawText}"`).not.toBeNull();
    createdTicketCode = match![0];
  });

  test("Test 3 — Authority Command Dashboard, Map Resize & Corridor Bundling (/authority)", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await seedOfficialSession(page);
    await page.goto("/authority", { waitUntil: "networkidle" });

    // Assert KPI cards, Recharts charts, and Leaflet markers render
    await expect(
      page.getByText("Total Tickets", { exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    const chartsSection = page.locator(
      'section[aria-label="Defect distribution charts"]',
    );
    await expect(chartsSection).toBeVisible({ timeout: 15_000 });
    const showChartsButton = chartsSection.getByRole("button", {
      name: /Show Charts/i,
    });
    if (await showChartsButton.isVisible()) {
      await showChartsButton.click();
    }
    await expect(
      page.locator(".recharts-responsive-container").first(),
    ).toBeVisible({ timeout: 15_000 });
    expect(
      await page.locator(".recharts-responsive-container").count(),
    ).toBeGreaterThanOrEqual(3);

    const leafletContainer = page.locator(".leaflet-container").first();
    await expect(leafletContainer).toBeVisible({ timeout: 15_000 });
    await expect(
      page.locator("path.leaflet-interactive").first(),
    ).toBeVisible({ timeout: 15_000 });

    // Click Map Only toggle and assert map container expands on desktop
    await page.getByRole("button", { name: /Map Only/i }).click();
    await page.waitForTimeout(300);
    const viewport = page.viewportSize();
    const mapBox = await leafletContainer.boundingBox();
    expect(mapBox).not.toBeNull();
    if (viewport && viewport.width >= 1024) {
      expect(mapBox!.width).toBeGreaterThan(800);
    }

    // Switch back to Split View and open RD-2026-0001
    await page.getByRole("button", { name: /Split View/i }).click();
    await page.locator('input[aria-label="Search tickets"]').fill("RD-2026-0001");
    const targetRow = page.locator('tr:has-text("RD-2026-0001")').first();
    await expect(targetRow).toBeVisible({ timeout: 15_000 });
    await targetRow.getByRole("button", { name: /Inspect/i }).click();

    const drawer = page.locator('[data-slot="sheet-content"]');
    await expect(drawer).toBeVisible({ timeout: 15_000 });

    // Scan Corridor Work-Order Bundling at 5000m
    await drawer.locator('button[aria-label="Corridor scan radius"]').click();
    await page.locator('[data-slot="select-item"]:has-text("5000m")').click();
    await drawer
      .getByRole("button", { name: /Scan Corridor for Pending Tickets/i })
      .click();

    await expect(drawer.locator("text=/\\d+m away/").first()).toBeVisible({
      timeout: 20_000,
    });
    expect(pageErrors).toEqual([]);
  });

  test("Test 4 — Crew Dispatch & AI Proof-of-Repair Lifecycle (TicketDetailDrawer)", async ({
    page,
  }, testInfo) => {
    expect(createdTicketCode, "Ticket code from Test 2").toBeTruthy();

    const repairedPath = testInfo.outputPath("repaired.jpg");
    await downloadImageTo(REPAIRED_ROAD_IMAGE_URL, repairedPath);

    await seedOfficialSession(page);
    await page.goto("/authority", { waitUntil: "networkidle" });
    await page
      .locator('input[aria-label="Search tickets"]')
      .fill(createdTicketCode!);

    const ticketRow = page
      .locator(`tr:has-text("${createdTicketCode}")`)
      .first();
    await expect(ticketRow).toBeVisible({ timeout: 20_000 });
    await ticketRow.getByRole("button", { name: /Inspect/i }).click();

    const drawer = page.locator('[data-slot="sheet-content"]');
    await expect(drawer).toBeVisible({ timeout: 15_000 });

    // Set Status to IN_PROGRESS and Assigned Crew to "Playwright Rapid Crew"
    await drawer.locator("#drawer-status").click();
    await page
      .locator('[data-slot="select-item"]:has-text("In Progress")')
      .click();
    await drawer.locator("#drawer-assigned").fill("Playwright Rapid Crew");
    await drawer
      .getByRole("button", { name: /Save Operational Updates/i })
      .click();

    await expect(drawer.getByText("Ticket updated successfully")).toBeVisible({
      timeout: 20_000,
    });

    // Upload clean paved road JPEG into AI Proof-of-Repair Verification
    await drawer.locator("#after-repair-photo-input").setInputFiles(repairedPath);
    await drawer
      .getByRole("button", { name: /Verify Repair & Resolve Ticket/i })
      .click();

    const verdictLocator = drawer.locator(
      "text=/Repair Verified & Resolved|Residual Damage Flagged — Needs Review/",
    );
    await expect(verdictLocator).toBeVisible({ timeout: 50_000 });
    const verdictText = (await verdictLocator.innerText()).trim();
    expectedVerifiedStatusLabel = verdictText.includes(
      "Repair Verified & Resolved",
    )
      ? "Resolved"
      : "Needs Review";
  });

  test("Test 5 — Citizen Live Tracker Verification (/citizen?tab=track)", async ({
    page,
  }) => {
    expect(createdTicketCode, "Ticket code from Test 2").toBeTruthy();

    await seedOfficialSession(page);
    await page.goto("/citizen?tab=track", { waitUntil: "networkidle" });
    await page
      .locator('input[aria-label="Ticket code or numeric ID"]')
      .fill(createdTicketCode!);
    await page.getByRole("button", { name: /Check Status/i }).click();

    await expect(page.getByText("Repair Lifecycle")).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByText(expectedVerifiedStatusLabel).first(),
    ).toBeVisible();
    await expect(page.getByText("Playwright Rapid Crew")).toBeVisible();
    await expect(
      page.getByText("Before Repair (Reported Image)"),
    ).toBeVisible();
    await expect(
      page.getByText("After Repair / Verification Image"),
    ).toBeVisible();
  });

  test("Test 6 — Rapid Portal Switching Guard & Cleanup", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await seedOfficialSession(page);
    await page.goto("/citizen", { waitUntil: "networkidle" });

    const nav = page.locator('nav[aria-label="Portal navigation"]');
    for (let i = 0; i < 5; i++) {
      await nav.getByRole("link", { name: /Authority Dashboard/i }).click();
      await page.waitForTimeout(120);
      await nav.getByRole("link", { name: /Citizen Portal/i }).click();
      await page.waitForTimeout(120);
    }

    await expect(page.getByText(/Reload Page/i)).toHaveCount(0);
    expect(pageErrors, "Uncaught page errors during rapid switching").toEqual(
      [],
    );

    // Delete temporary test ticket via UI on /authority
    if (createdTicketCode) {
      await page.goto("/authority", { waitUntil: "networkidle" });
      await page
        .locator('input[aria-label="Search tickets"]')
        .fill(createdTicketCode);

      const ticketRow = page
        .locator(`tr:has-text("${createdTicketCode}")`)
        .first();
      await expect(ticketRow).toBeVisible({ timeout: 20_000 });
      await ticketRow.getByRole("button", { name: /Inspect/i }).click();

      const drawer = page.locator('[data-slot="sheet-content"]');
      await expect(drawer).toBeVisible({ timeout: 15_000 });
      await drawer.getByRole("button", { name: /^Delete Ticket$/i }).click();

      const dialog = page.locator('[data-slot="dialog-content"]');
      await expect(dialog).toBeVisible({ timeout: 10_000 });
      await dialog
        .getByRole("button", { name: /Confirm Permanent Delete/i })
        .click();

      await expect(dialog).toBeHidden({ timeout: 20_000 });
      await expect(drawer).toBeHidden({ timeout: 20_000 });
      createdTicketCode = null;
    }

    // Confirm backend analytics summary returns to the clean 6 demo tickets
    const summaryRes = await fetch(
      `${BACKEND_BASE_URL}/api/v1/analytics/summary`,
    );
    expect(summaryRes.ok).toBe(true);
    const summary = (await summaryRes.json()) as { total_tickets: number };
    expect(summary.total_tickets).toBe(6);
  });
});
