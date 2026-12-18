import { test, expect } from "./helpers/assertions";
import { authStatePath } from "./helpers/auth";

function futureDateTimeLocal(daysAhead: number): string {
  const dt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
  return dt.toISOString().slice(0, 16);
}

test.describe("Workflow 1: Multi-role profiles & visibility", () => {
  test("all role personas render public /u/[handle] pages", async ({ page }) => {
    const handles = [
      { handle: "organizer", name: "Demo Organizer" },
      { handle: "judge", name: "Demo Judge" },
      { handle: "mentor", name: "Demo Mentor" },
      { handle: "sponsor-rep", name: "Demo Sponsor Rep" },
      { handle: "participant", name: "Demo Participant" },
      { handle: "speaker", name: "Demo Speaker" },
    ];

    for (const persona of handles) {
      const res = await page.goto(`/u/${persona.handle}`);
      expect(res?.status()).toBe(200);
      await expect(page.getByText(persona.name)).toBeVisible();
    }
  });

  test("user can edit profile, toggle visibility private -> public, and verify /u/[handle]", async ({
    browser,
  }) => {
    const speakerCtx = await browser.newContext({
      storageState: authStatePath("speaker"),
    });
    const publicCtx = await browser.newContext();
    const page = await speakerCtx.newPage();
    const publicPage = await publicCtx.newPage();

    try {
      await page.goto("/settings");
      await expect(
        page.getByRole("heading", { name: "Settings" }),
      ).toBeVisible();

      const updatedBio = "Updated speaker bio for E2E verification.";
      await page.locator("#bio").fill(updatedBio);
      await page.locator("#visibility").click();
      await page
        .getByRole("option", { name: /Private — hidden from public directory/i })
        .click();
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Profile updated successfully")).toBeVisible();

      await publicPage.goto("/u/speaker");
      await expect(
        publicPage.getByText(/404|could not be found|not found/i).first(),
      ).toBeVisible();
      await expect(publicPage.getByText("Demo Speaker")).toHaveCount(0);

      await page.reload();
      await page.locator("#visibility").click();
      await page
        .getByRole("option", { name: /Public — visible at \/u\/handle/i })
        .click();
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Profile updated successfully")).toBeVisible();

      const publicRes = await publicPage.goto("/u/speaker");
      expect(publicRes?.status()).toBe(200);
      await expect(publicPage.getByText(updatedBio)).toBeVisible();
    } finally {
      await speakerCtx.close();
      await publicCtx.close();
    }
  });
});

test.describe.serial("Workflows 2-8: Full Multi-Role Event Lifecycle", () => {
  const runId = Date.now();
  const eventName = `Lifecycle E2E ${runId}`;
  const sponsorOrgName = `E2E Sponsor Org ${runId}`;
  let eventSlug = "";

  test("Workflow 2: Organizer creates event, adds track & rubric, and publishes", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const page = await ctx.newPage();

    try {
      await page.goto("/events/new");
      await page.locator("#name").fill(eventName);
      await page
        .locator("#description")
        .fill("End-to-end multi-role lifecycle test event.");
      await page.locator("#startsAt").fill(futureDateTimeLocal(5));
      await page.locator("#endsAt").fill(futureDateTimeLocal(7));
      await page.locator("#location").fill("San Francisco, CA");
      await page.getByRole("button", { name: "Create Event" }).click();

      await expect(page).toHaveURL(/\/events\/lifecycle-e2e-/);
      eventSlug = page.url().split("/events/")[1].split("/")[0];
      expect(eventSlug).toBeTruthy();

      await page.getByRole("link", { name: "Manage" }).click();
      await expect(page).toHaveURL(new RegExp(`/events/${eventSlug}/manage$`));

      await page.getByRole("tab", { name: "Tracks & Rubrics" }).click();
      await page.getByRole("button", { name: "+ Add Track" }).click();
      await page.locator("#trackName").fill("Core Track");
      await page.locator("#trackPrize").fill("Grand Prize");
      await page.getByRole("button", { name: "Add Track" }).click();
      await expect(page.getByText("Core Track")).toBeVisible();

      await page.getByRole("button", { name: "Rubric" }).click();
      await page.getByRole("button", { name: "+ Add Criterion" }).click();
      await page.getByPlaceholder("Criterion name").fill("Innovation");
      await page.getByPlaceholder("Weight %").fill("100");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await expect(page.getByText("Innovation")).toBeVisible();

      await page.getByRole("button", { name: "Publish Event" }).click();
      await expect(
        page.getByRole("button", { name: /Start Event/i }),
      ).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test("Workflow 3: Bidirectional Sponsor Flow (sponsor_to_event & organizer_to_sponsor)", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const sponsorCtx = await browser.newContext({
      storageState: authStatePath("sponsor-rep"),
    });
    const orgPage = await orgCtx.newPage();
    const sponsorPage = await sponsorCtx.newPage();

    try {
      // Organizer enables Seeking Sponsors
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("tab", { name: "Sponsors" }).click();
      await orgPage.getByRole("switch", { name: "Seeking sponsors" }).click();
      await expect(
        orgPage.getByText("Event is now listed as seeking sponsors."),
      ).toBeVisible();

      // Inbound flow: sponsor-rep requests to sponsor via /sponsors
      await sponsorPage.goto(`/sponsors?q=${encodeURIComponent(eventName)}`);
      await expect(sponsorPage.getByText(eventName)).toBeVisible();
      await sponsorPage
        .getByRole("button", { name: "Request to Sponsor" })
        .first()
        .click();
      await sponsorPage
        .getByRole("button", { name: "Send Request" })
        .click();
      await expect(
        sponsorPage
          .getByText(`Sponsorship request sent to ${eventName}.`)
          .first(),
      ).toBeVisible();

      // Organizer approves inbound request -> confirms Draft Sponsor
      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "Sponsors" }).click();
      await orgPage.getByRole("button", { name: "Approve" }).first().click();
      await expect(orgPage.getByText("Draft Sponsors (1)")).toBeVisible();
      await orgPage.getByRole("button", { name: "Confirm Sponsor" }).click();
      await expect(orgPage.getByText("Confirmed Sponsors (1)")).toBeVisible();

      // Outbound flow: sponsor-rep creates second org & opts into public directory
      await sponsorPage.goto("/organizations");
      await sponsorPage.getByPlaceholder("Organization name").fill(sponsorOrgName);
      await sponsorPage.getByRole("button", { name: "Create", exact: true }).click();
      await expect(sponsorPage.getByText(sponsorOrgName).first()).toBeVisible();

      await sponsorPage
        .getByRole("switch", {
          name: `Enable public sponsor profile for ${sponsorOrgName}`,
        })
        .click();
      const orgCard = sponsorPage
        .locator("[data-slot='card']", { hasText: sponsorOrgName })
        .filter({ hasText: "Save Sponsor Profile" });
      await orgCard
        .getByRole("button", { name: "Save Sponsor Profile" })
        .click();
      await expect(
        orgCard.getByText("Public sponsor profile enabled."),
      ).toBeVisible();

      // Organizer sends outbound invite to new sponsor org
      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "Sponsors" }).click();
      await orgPage.locator("#invite-org-select").click();
      await orgPage
        .getByRole("option", { name: new RegExp(sponsorOrgName) })
        .click();
      await orgPage
        .getByRole("button", { name: "Send Sponsorship Invite" })
        .click();
      await expect(orgPage.getByText("Awaiting org response")).toBeVisible();

      // Target sponsor rep accepts outbound invite on /organizations
      await sponsorPage.reload();
      const updatedCard = sponsorPage
        .locator("[data-slot='card']", { hasText: sponsorOrgName })
        .filter({ hasText: "Save Sponsor Profile" });
      await updatedCard.getByRole("button", { name: "Accept Invite" }).click();
      await expect(
        updatedCard.getByText(/Sponsorship invite accepted/i),
      ).toBeVisible();

      // Organizer confirms the newly approved Draft Sponsor
      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "Sponsors" }).click();
      await orgPage.getByRole("button", { name: "Confirm Sponsor" }).click();
      await expect(orgPage.getByText("Confirmed Sponsors (2)")).toBeVisible();
    } finally {
      await orgCtx.close();
      await sponsorCtx.close();
    }
  });

  test("Workflows 4 & 5: Judges & Mentors via Invite AND Self-Signup", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const judgeCtx = await browser.newContext({
      storageState: authStatePath("judge"),
    });
    const mentorCtx = await browser.newContext({
      storageState: authStatePath("mentor"),
    });
    const coOrgCtx = await browser.newContext({
      storageState: authStatePath("co-organizer"),
    });
    const speakerCtx = await browser.newContext({
      storageState: authStatePath("speaker"),
    });

    const orgPage = await orgCtx.newPage();
    const judgePage = await judgeCtx.newPage();
    const mentorPage = await mentorCtx.newPage();
    const coOrgPage = await coOrgCtx.newPage();
    const speakerPage = await speakerCtx.newPage();

    try {
      // Organizer invites judge and mentor
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("tab", { name: "People" }).click();

      await orgPage.getByPlaceholder("Email address").fill("judge@panelist.dev");
      await orgPage.getByRole("button", { name: "Invite" }).click();
      await expect(orgPage.getByText("Invitation sent")).toBeVisible();
      await expect(orgPage.getByPlaceholder("Email address")).toHaveValue("");

      await orgPage.getByPlaceholder("Email address").fill("mentor@panelist.dev");
      await orgPage
        .locator("[data-slot='card']", { hasText: "Invite People" })
        .getByRole("combobox")
        .click();
      await orgPage.getByRole("option", { name: "Mentor" }).click();
      await orgPage.getByRole("button", { name: "Invite" }).click();
      await expect(orgPage.getByPlaceholder("Email address")).toHaveValue("");

      // Judge accepts invitation
      await judgePage.goto(`/events/${eventSlug}`);
      await judgePage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await judgePage.getByRole("button", { name: "Accept" }).click();
      await expect(judgePage.getByText("accepted")).toBeVisible();

      // Mentor accepts invitation
      await mentorPage.goto(`/events/${eventSlug}`);
      await mentorPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await mentorPage.getByRole("button", { name: "Accept" }).click();
      await expect(mentorPage.getByText("accepted")).toBeVisible();

      // Self-signup as Judge (co-organizer persona)
      await coOrgPage.goto(`/events/${eventSlug}`);
      await coOrgPage.getByRole("combobox", { name: "Choose your role" }).click();
      await coOrgPage.getByRole("option", { name: "Judge" }).click();
      await coOrgPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await coOrgPage.getByRole("button", { name: "Apply as Judge" }).click();
      await expect(coOrgPage.getByText("Application submitted!")).toBeVisible();

      // Self-signup as Mentor (speaker persona)
      await speakerPage.goto(`/events/${eventSlug}`);
      await speakerPage.getByRole("combobox", { name: "Choose your role" }).click();
      await speakerPage.getByRole("option", { name: "Mentor" }).click();
      await speakerPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await speakerPage.getByRole("button", { name: "Apply as Mentor" }).click();
      await expect(speakerPage.getByText("Application submitted!")).toBeVisible();

      // Organizer approves both self-signup applications
      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "People" }).click();
      const pendingAcceptButtons = orgPage.getByRole("button", { name: "Accept" });
      await expect(pendingAcceptButtons).toHaveCount(2);
      await pendingAcceptButtons.first().click();
      await expect(pendingAcceptButtons).toHaveCount(1);
      await pendingAcceptButtons.first().click();
      await expect(pendingAcceptButtons).toHaveCount(0);
      await expect(orgPage.getByText("Judges (2 accepted)")).toBeVisible();
      await expect(orgPage.getByText("Mentors (2 accepted)")).toBeVisible();
    } finally {
      await orgCtx.close();
      await judgeCtx.close();
      await mentorCtx.close();
      await coOrgCtx.close();
      await speakerCtx.close();
    }
  });

  test("Workflow 6: Participant signup, team creation & project submission", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const partCtx = await browser.newContext({
      storageState: authStatePath("participant"),
    });
    const orgPage = await orgCtx.newPage();
    const partPage = await partCtx.newPage();

    try {
      await partPage.goto(`/events/${eventSlug}`);
      await partPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await partPage
        .getByRole("button", { name: "Register as Participant" })
        .click();
      await expect(partPage.getByText("Registered!")).toBeVisible();

      // Organizer starts event (open -> live)
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("button", { name: /Start Event/i }).click();
      await expect(
        orgPage.getByRole("button", { name: "Close Submissions" }),
      ).toBeVisible();

      // Participant creates team & submits project
      await partPage.reload();
      await partPage.getByRole("button", { name: "Create a Team" }).click();
      await partPage.getByPlaceholder("Team name").fill("Lifecycle Builders");
      await partPage.getByRole("button", { name: "Create", exact: true }).click();
      await expect(
        partPage.getByText("Your Team: Lifecycle Builders"),
      ).toBeVisible();

      await partPage.locator("#subTitle").fill("Lifecycle Demo App");
      await partPage
        .locator("#subDesc")
        .fill("Built during full lifecycle E2E test.");
      await partPage
        .locator("#repoUrl")
        .fill("https://github.com/FasterApiWeb/panelist");
      await partPage.getByRole("button", { name: "Submit Project" }).click();
      await expect(partPage.getByText("Submission received!")).toBeVisible();
    } finally {
      await orgCtx.close();
      await partCtx.close();
    }
  });

  test("Workflow 8: Single canonical QR ticket per individual irrespective of multi-role + check-in", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const multiCtx = await browser.newContext({
      storageState: authStatePath("multi-role"),
    });
    const orgPage = await orgCtx.newPage();
    const multiPage = await multiCtx.newPage();

    try {
      // Invite multi-role user as BOTH judge AND mentor on the same event
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("tab", { name: "People" }).click();
      const inviteCard = orgPage.locator("[data-slot='card']", {
        hasText: "Invite People",
      });

      await orgPage
        .getByPlaceholder("Email address")
        .fill("multi-role@panelist.dev");
      await inviteCard.getByRole("combobox").click();
      await orgPage.getByRole("option", { name: "Judge" }).click();
      await orgPage.getByRole("button", { name: "Invite" }).click();
      await expect(orgPage.getByText("Invitation sent")).toBeVisible();
      await expect(orgPage.getByPlaceholder("Email address")).toHaveValue("");

      await orgPage
        .getByPlaceholder("Email address")
        .fill("multi-role@panelist.dev");
      await inviteCard.getByRole("combobox").click();
      await orgPage.getByRole("option", { name: "Mentor" }).click();
      await orgPage.getByRole("button", { name: "Invite" }).click();
      await expect(orgPage.getByPlaceholder("Email address")).toHaveValue("");

      // Multi-role user accepts both invitations
      await multiPage.goto(`/events/${eventSlug}`);
      const acceptButtons = multiPage.getByRole("button", { name: "Accept" });
      await expect(acceptButtons).toHaveCount(2);
      await multiPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .first()
        .click();
      await acceptButtons.first().click();
      await expect(acceptButtons).toHaveCount(1);
      await multiPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .first()
        .click();
      await acceptButtons.first().click();
      await expect(acceptButtons).toHaveCount(0);

      // Organizer bulk issues tickets -> exactly 1 ticket per unique individual
      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "Check-in" }).click();
      await orgPage.getByRole("button", { name: "Issue All Tickets" }).click();
      await expect(orgPage.getByText(/Issued \d+ tickets/)).toBeVisible();

      // Verify Multi-Role User has exactly ONE ticket row with BOTH role badges
      const multiRows = orgPage.locator("div.rounded-md.border", {
        hasText: "Multi-Role User",
      });
      await expect(multiRows).toHaveCount(1);
      await expect(multiRows.getByText("judge", { exact: true })).toBeVisible();
      await expect(multiRows.getByText("mentor", { exact: true })).toBeVisible();

      const multiQrCode = (
        await multiRows.locator("code").innerText()
      ).trim();
      expect(multiQrCode).toMatch(/^PNL-[0-9A-F]{32}$/);

      // Verify /tickets for Multi-Role User shows ONE card for this event with both role badges
      await multiPage.goto("/tickets");
      const myEventCards = multiPage.locator("[data-slot='card']", {
        hasText: eventName,
      });
      await expect(myEventCards).toHaveCount(1);
      await expect(myEventCards.getByText(multiQrCode)).toBeVisible();
      await expect(myEventCards.getByText("judge", { exact: true })).toBeVisible();
      await expect(myEventCards.getByText("mentor", { exact: true })).toBeVisible();

      // Organizer checks in Multi-Role User using their single canonical QR code
      await orgPage.getByLabel("Ticket code").fill(multiQrCode);
      await orgPage.getByRole("button", { name: "Check In" }).click();
      await expect(
        orgPage.getByText(/Checked in: Multi-Role User/i),
      ).toBeVisible();
    } finally {
      await orgCtx.close();
      await multiCtx.close();
    }
  });

  test("Workflow 7: Complete lifecycle, issue certificates & verify recipient views", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const partCtx = await browser.newContext({
      storageState: authStatePath("participant"),
    });
    const orgPage = await orgCtx.newPage();
    const partPage = await partCtx.newPage();

    try {
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("button", { name: "Close Submissions" }).click();
      await expect(
        orgPage.getByRole("button", { name: "Start Judging" }),
      ).toBeVisible();
      await orgPage.getByRole("button", { name: "Start Judging" }).click();
      await expect(
        orgPage.getByRole("button", { name: "Publish Results" }),
      ).toBeVisible();
      await orgPage.getByRole("button", { name: "Publish Results" }).click();
      await expect(
        orgPage.getByRole("button", { name: "Release Certificates" }),
      ).toBeVisible();
      await orgPage.getByRole("button", { name: "Release Certificates" }).click();
      await expect(
        orgPage.getByRole("button", { name: "Release Certificates" }),
      ).toHaveCount(0);

      await orgPage.getByRole("tab", { name: "Certificates" }).click();
      await orgPage.getByRole("button", { name: "Issue Participation" }).click();
      await expect(
        orgPage.getByText(/Issued \d+ participation certificates/i),
      ).toBeVisible();

      await orgPage.getByRole("button", { name: "Issue Judging" }).click();
      await expect(
        orgPage.getByText(/Issued \d+ judging certificates/i),
      ).toBeVisible();

      // Issue individual winner certificate to Demo Participant
      await orgPage.locator("#cert-recipient").click();
      await orgPage
        .getByRole("option", { name: /Demo Participant/i })
        .click();
      await orgPage.getByRole("button", { name: "Issue Certificate" }).click();
      await expect(orgPage.getByText("Issued winner certificate")).toBeVisible();

      // Recipient views certificates on /dashboard and /u/participant
      await partPage.goto("/dashboard");
      const certCard = partPage.locator("[data-slot='card']", {
        hasText: "Your Certificates",
      });
      await expect(certCard.getByText(eventName).first()).toBeVisible();
      await expect(certCard.getByText("winner", { exact: true })).toBeVisible();

      await partPage.goto("/u/participant");
      await expect(partPage.getByText(eventName).first()).toBeVisible();
    } finally {
      await orgCtx.close();
      await partCtx.close();
    }
  });
});
