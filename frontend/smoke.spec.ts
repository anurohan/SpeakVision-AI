import { test, expect } from "@playwright/test";
test("dashboard, topics, video, pause, landmarks, replay and privacy", async ({
  page,
}) => {
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto("/");
  await expect(page.getByText("Practice modes")).toBeVisible();
  await page.screenshot({ path: "test-results/dashboard.png" });
  await page.locator('aside a[href="/practice"]').click();
  for (const l of ["Hard", "Medium", "Easy"]) {
    await page.getByRole("button", { name: l }).click();
    await expect(page.locator(".tile")).toHaveCount(60);
  }
  await page.locator(".tile").first().click();
  await page.getByLabel("Camera & local tracking").check();
  await page.getByLabel("Save recording for replay").check();
  await page.getByText("Start recording").click();
  await expect(page.getByText(/Face .*Shoulders/)).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByText("Resume").click();
  await expect(page.getByText(/Captured [0-9]+ KB/)).toBeVisible({
    timeout: 15000,
  });
  await page.getByText("End & review").click();
  await expect(page.getByText("Speech metrics")).toBeVisible();
  await page.reload();
  await page.locator("video").evaluate((v: HTMLVideoElement) => v.play());
  page.on("dialog", (d) => d.accept());
  await page.getByText("Delete recording").click();
  await expect(page.locator("video")).toHaveCount(0);
  await page.request.delete("/api/account");
});
test("voice room and typed fallback", async ({ page }) => {
  test.setTimeout(110000);
  await page.goto("/conversation/1");
  await page.getByLabel("Avatar").selectOption("Leo");
  await page.getByText("Start recording").click();
  await expect(page.getByText(/· Connected/)).toBeVisible();
  await page.getByPlaceholder("Type a turn or Hindi idea").fill("I has a dog");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator(".transcript p")).toHaveCount(3, {
    timeout: 30000,
  });
  await page.getByText("End & review").click();
  await expect(page.getByText("I have a dog", { exact: true })).toBeVisible();
  if (await page.getByText(/Preparing AI feedback/).count())
    await expect(page.getByText("AI coaching · estimates")).toBeVisible({
      timeout: 60000,
    });
  await page.goto("/mistakes");
  await page.getByText("Mark understood").click();
  await expect(page.getByText("Understood ✓")).toBeVisible();
  await page.request.delete("/api/account");
});
test("permission denied", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Permission denied", "NotAllowedError");
    };
  });
  await page.goto("/practice/5");
  await page.getByText("Start recording").click();
  await expect(page.getByText(/Could not start/)).toBeVisible();
  await page.request.delete("/api/account");
});
test("training modes and learning pages", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const route of [
    "interview/121",
    "discussion/62",
    "presentation/155",
    "assessment/121",
  ]) {
    await page.goto("/" + route);
    await expect(page.getByText("Start recording")).toBeVisible();
    if (route.startsWith("interview"))
      await page.locator("fieldset select").first().selectOption("Behavioral");
    if (route.startsWith("presentation"))
      await page.locator("input[type=file]").setInputFiles({
        name: "slide.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><text y="20">Slide</text></svg>',
        ),
      });
    await page.getByText("Start recording").click();
    await expect(page.getByText("● Recording")).toBeVisible();
    await page.waitForTimeout(550);
    await page.getByText("End & review").click();
    await expect(page.getByText("Speech metrics")).toBeVisible({
      timeout: 15000,
    });
  }
  for (const route of [
    "analytics",
    "history",
    "vocabulary",
    "challenges",
    "settings",
  ]) {
    await page.goto("/" + route);
    await expect(page.locator("article h1")).toBeVisible();
  }
  expect(errors).toEqual([]);
  await page.request.delete("/api/account");
});
test("account upgrade, preferences and sign in", async ({ page }) => {
  await page.goto("/settings");
  const email = "smoke" + Date.now() + "@example.org";
  await page.getByPlaceholder("Name", { exact: true }).fill("Smoke");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Password/).fill("temporary test 123");
  await page.getByText("Create account").click();
  await expect(page.getByText("Sign out")).toBeVisible();
  await page.getByLabel("Daily minutes").fill("15");
  await page.getByText("Save preferences").click();
  await expect(page.getByText("Preferences saved")).toBeVisible();
  await page.getByText("Sign out").click();
  await page.waitForURL("http://localhost:5173/");
  await page.goto("/settings");
  await page.getByText("Sign in instead").click();
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Password/).fill("temporary test 123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Welcome, Smoke!")).toBeVisible();
  await expect(page.getByText("/ 15")).toBeVisible();
  await page.request.delete("/api/account");
});

test("coach preview and saved audio visualizer", async ({ page }) => {
  await page.goto("/settings");
  await page
    .getByRole("combobox", { name: "Coach", exact: true })
    .selectOption("Clara");
  await page.getByLabel("Coach display").selectOption("Orbit");
  await page.getByText("Save preferences").click();
  await expect(page.getByText("Preferences saved")).toBeVisible();
  await page.goto("/conversation/1");
  await expect(page.getByLabel("Avatar")).toHaveValue("Clara");
  await expect(page.locator(".coach canvas")).toHaveAttribute(
    "aria-label",
    "Orbit audio visualizer",
  );
  await expect(page.getByLabel("Avatar").locator("option")).toHaveCount(10);
  await page.getByRole("button", { name: "Preview voice" }).click();
  await expect(page.locator(".coach b")).toContainText("Speaking");
  await page.getByRole("button", { name: "Stop preview" }).click();
  for (const name of ["Pulse", "Aurora", "Spectrum", "Halo"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".coach canvas")).toHaveAttribute(
      "aria-label",
      name + " audio visualizer",
    );
  }
  await page.request.delete("/api/account");
});
