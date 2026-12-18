import { test, expect } from "./helpers/assertions";
import { authStatePath } from "./helpers/auth";

function futureDateTimeLocal(daysAhead: number): string {
  const dt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
  return dt.toISOString().slice(0, 16);
}

test.describe.serial("All 6 Multi-Role Combinations End-to-End", () => {
  const runId = Date.now();
  const eventName = `Multi-Role E2E ${runId}`;
  let eventSlug = "";

  test("1. Setup event, confirm sponsor, and create General + Sponsor-linked tracks with rubrics", async ({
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
      await orgPage.goto("/events/new");
      await orgPage.locator("#name").fill(eventName);
      await orgPage
        .locator("#description")
        .fill("End-to-end verification of all 6 multi-role combinations.");
      await orgPage.locator("#startsAt").fill(futureDateTimeLocal(5));
      await orgPage.locator("#endsAt").fill(futureDateTimeLocal(7));
      await orgPage.locator("#location").fill("Austin, TX");
      await orgPage.getByRole("button", { name: "Create Event" }).click();

      await expect(orgPage).toHaveURL(/\/events\/multi-role-e2e-/);
      eventSlug = orgPage.url().split("/events/")[1].split("/")[0];
      expect(eventSlug).toBeTruthy();

      await orgPage.getByRole("link", { name: "Manage" }).click();
      await expect(orgPage).toHaveURL(
        new RegExp(`/events/${eventSlug}/manage$`),
      );

      // Add General Track + Rubric
      await orgPage.getByRole("tab", { name: "Tracks & Rubrics" }).click();
      await orgPage.getByRole("button", { name: "+ Add Track" }).click();
      await orgPage.locator("#trackName").fill("General Track");
      await orgPage.locator("#trackPrize").fill("Overall Prize");
      await orgPage.getByRole("button", { name: "Add Track" }).click();
      await expect(orgPage.getByText("General Track")).toBeVisible();

      const generalCard = orgPage.locator("[data-slot='card']", {
        hasText: "General Track",
      });
      await generalCard.getByRole("button", { name: "Rubric" }).click();
      await generalCard.getByRole("button", { name: "+ Add Criterion" }).click();
      await generalCard.getByPlaceholder("Criterion name").fill("Innovation");
      await generalCard.getByPlaceholder("Weight %").fill("100");
      await generalCard
        .getByRole("button", { name: "Add", exact: true })
        .click();
      await expect(generalCard.getByText("Innovation")).toBeVisible();

      // Publish event (draft -> open) and enable Seeking Sponsors
      await orgPage.getByRole("button", { name: "Publish Event" }).click();
      await expect(
        orgPage.getByRole("button", { name: /Start Event/i }),
      ).toBeVisible();

      await orgPage.getByRole("tab", { name: "Sponsors" }).click();
      await orgPage.getByRole("switch", { name: "Seeking sponsors" }).click();
      await expect(
        orgPage.getByText("Event is now listed as seeking sponsors."),
      ).toBeVisible();

      // Sponsor rep submits inbound sponsorship request via /sponsors
      await sponsorPage.goto(`/sponsors?q=${encodeURIComponent(eventName)}`);
      await expect(sponsorPage.getByText(eventName)).toBeVisible();
      await sponsorPage
        .getByRole("button", { name: "Request to Sponsor" })
        .first()
        .click();
      await sponsorPage.getByRole("button", { name: "Send Request" }).click();
      await expect(
        sponsorPage
          .getByText(`Sponsorship request sent to ${eventName}.`)
          .first(),
      ).toBeVisible();

      // Organizer approves and confirms sponsor
      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "Sponsors" }).click();
      await orgPage.getByRole("button", { name: "Approve" }).first().click();
      await expect(orgPage.getByText("Draft Sponsors (1)")).toBeVisible();
      await orgPage.getByRole("button", { name: "Confirm Sponsor" }).click();
      await expect(orgPage.getByText("Confirmed Sponsors (1)")).toBeVisible();

      // Add Sponsor Track linked to confirmed Demo Corp sponsor + Rubric
      await orgPage.getByRole("tab", { name: "Tracks & Rubrics" }).click();
      await orgPage.getByRole("button", { name: "+ Add Track" }).click();
      await orgPage.locator("#trackName").fill("Sponsor Track");
      await orgPage.locator("#trackPrize").fill("Sponsor Prize");
      await orgPage.locator("#trackSponsor").click();
      await orgPage.getByRole("option", { name: /Demo Corp/i }).click();
      await orgPage.getByRole("button", { name: "Add Track" }).click();
      await expect(orgPage.getByText("Sponsor Track")).toBeVisible();

      const sponsorTrackCard = orgPage.locator("[data-slot='card']", {
        hasText: "Sponsor Track",
      });
      await sponsorTrackCard.getByRole("button", { name: "Rubric" }).click();
      await sponsorTrackCard
        .getByRole("button", { name: "+ Add Criterion" })
        .click();
      await sponsorTrackCard
        .getByPlaceholder("Criterion name")
        .fill("Sponsor Fit");
      await sponsorTrackCard.getByPlaceholder("Weight %").fill("100");
      await sponsorTrackCard
        .getByRole("button", { name: "Add", exact: true })
        .click();
      await expect(sponsorTrackCard.getByText("Sponsor Fit")).toBeVisible();
    } finally {
      await orgCtx.close();
      await sponsorCtx.close();
    }
  });

  test("2. Acquire all 6 multi-role combinations via UI self-signup & invite, and verify participant conflict blocking", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const coOrgCtx = await browser.newContext({
      storageState: authStatePath("co-organizer"),
    });
    const judgeCtx = await browser.newContext({
      storageState: authStatePath("judge"),
    });
    const sponsorCtx = await browser.newContext({
      storageState: authStatePath("sponsor-rep"),
    });
    const partCtx = await browser.newContext({
      storageState: authStatePath("participant"),
    });

    const orgPage = await orgCtx.newPage();
    const coOrgPage = await coOrgCtx.newPage();
    const judgePage = await judgeCtx.newPage();
    const sponsorPage = await sponsorCtx.newPage();
    const partPage = await partCtx.newPage();

    try {
      // Combo 2/6 (organizer + judge) via UI self-signup on /events/[slug]
      await orgPage.goto(`/events/${eventSlug}`);
      await expect(orgPage.getByRole("link", { name: "Manage" })).toBeVisible();
      await expect(orgPage.getByText("Add another role")).toBeVisible();

      await orgPage.getByRole("combobox", { name: "Choose your role" }).click();
      // Participant must NOT be offered to an organizer
      await expect(
        orgPage.getByRole("option", { name: "Participant" }),
      ).toHaveCount(0);
      await orgPage.getByRole("option", { name: "Judge" }).click();
      await orgPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await orgPage.getByRole("button", { name: "Apply as Judge" }).click();
      await expect(
        orgPage.getByText("Application submitted!"),
      ).toBeVisible();

      // Approve organizer's own judge application, then invite self as Mentor -> Combo 4 (organizer + judge + mentor)
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("tab", { name: "People" }).click();
      await orgPage.getByRole("button", { name: "Accept" }).first().click();
      await expect(orgPage.getByText("Judges (1 accepted)")).toBeVisible();

      const inviteCard = orgPage.locator("[data-slot='card']", {
        hasText: "Invite People",
      });
      await orgPage
        .getByPlaceholder("Email address")
        .fill("organizer@panelist.dev");
      await inviteCard.getByRole("combobox").click();
      await orgPage.getByRole("option", { name: "Mentor" }).click();
      await orgPage.getByRole("button", { name: "Invite" }).click();
      await expect(orgPage.getByText("Invitation sent")).toBeVisible();
      await expect(orgPage.getByPlaceholder("Email address")).toHaveValue("");

      // Organizer accepts Mentor invitation -> now holds organizer + judge + mentor (3 roles!)
      await orgPage.goto(`/events/${eventSlug}`);
      await orgPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await orgPage.getByRole("button", { name: "Accept" }).click();
      await expect(orgPage.getByText("Registered as")).toHaveCount(2);

      // Invite judge@panelist.dev as Judge, sponsor-rep@panelist.dev as Sponsor Rep + Judge,
      // and co-organizer@panelist.dev as Co-organizer + Sponsor Rep
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("tab", { name: "People" }).click();

      async function inviteUser(email: string, roleLabel: string) {
        await orgPage.getByPlaceholder("Email address").fill(email);
        await inviteCard.getByRole("combobox").click();
        await orgPage.getByRole("option", { name: roleLabel }).click();
        await orgPage.getByRole("button", { name: "Invite" }).click();
        await expect(orgPage.getByPlaceholder("Email address")).toHaveValue("");
      }

      await inviteUser("judge@panelist.dev", "Judge");
      await inviteUser("sponsor-rep@panelist.dev", "Sponsor Rep");
      await inviteUser("sponsor-rep@panelist.dev", "Judge");
      await inviteUser("co-organizer@panelist.dev", "Co-organizer");
      await inviteUser("co-organizer@panelist.dev", "Sponsor Rep");

      // Combo 1 (judge + mentor): judge accepts Judge invite, then self-applies as Mentor via UI!
      await judgePage.goto(`/events/${eventSlug}`);
      await judgePage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await judgePage.getByRole("button", { name: "Accept" }).click();
      await expect(judgePage.getByText("Add another role")).toBeVisible();

      await judgePage
        .getByRole("combobox", { name: "Choose your role" })
        .click();
      await expect(
        judgePage.getByRole("option", { name: "Participant" }),
      ).toHaveCount(0);
      await expect(
        judgePage.getByRole("option", { name: "Judge" }),
      ).toHaveCount(0);
      await judgePage.getByRole("option", { name: "Mentor" }).click();
      await judgePage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await judgePage.getByRole("button", { name: "Apply as Mentor" }).click();
      await expect(
        judgePage.getByText("Application submitted!"),
      ).toBeVisible();

      // Organizer approves judge's Mentor application
      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "People" }).click();
      const mentorsCard = orgPage.locator("[data-slot='card']", {
        hasText: "Mentors (",
      });
      await mentorsCard.getByRole("button", { name: "Accept" }).first().click();
      await expect(orgPage.getByText("Mentors (2 accepted)")).toBeVisible();

      // Combo 3 (judge + sponsor_rep): sponsor-rep accepts both Judge and Sponsor Rep invites
      await sponsorPage.goto(`/events/${eventSlug}`);
      const sponsorAcceptBtns = sponsorPage.getByRole("button", {
        name: "Accept",
      });
      await expect(sponsorAcceptBtns).toHaveCount(2);
      await sponsorPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .first()
        .click();
      await sponsorAcceptBtns.first().click();
      await expect(sponsorAcceptBtns).toHaveCount(1);
      await sponsorPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .first()
        .click();
      await sponsorAcceptBtns.first().click();
      await expect(sponsorAcceptBtns).toHaveCount(0);

      // Combo 5 (organizer/co_organizer + sponsor_rep): co-organizer accepts both & accesses /manage
      await coOrgPage.goto(`/events/${eventSlug}`);
      const coOrgAcceptBtns = coOrgPage.getByRole("button", { name: "Accept" });
      await expect(coOrgAcceptBtns).toHaveCount(2);
      await coOrgPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .first()
        .click();
      await coOrgAcceptBtns.first().click();
      await expect(coOrgAcceptBtns).toHaveCount(1);
      await coOrgPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .first()
        .click();
      await coOrgAcceptBtns.first().click();
      await expect(coOrgAcceptBtns).toHaveCount(0);

      await coOrgPage.reload();
      await expect(
        coOrgPage.getByRole("link", { name: "Manage" }),
      ).toBeVisible();
      await coOrgPage.goto(`/events/${eventSlug}/manage`);
      await expect(coOrgPage.getByText("Manage your event")).toBeVisible();

      // Negative check: Participant registers & is BLOCKED from combining with judge/mentor/co_organizer/sponsor_rep
      await partPage.goto(`/events/${eventSlug}`);
      await partPage
        .getByRole("checkbox", { name: /at least 18 years old/i })
        .click();
      await partPage
        .getByRole("button", { name: "Register as Participant" })
        .click();
      await expect(partPage.getByText("Registered!")).toBeVisible();
      await partPage.reload();
      await expect(partPage.getByText("Add another role")).toHaveCount(0);

      await orgPage.reload();
      await orgPage.getByRole("tab", { name: "People" }).click();
      for (const roleLabel of [
        "Judge",
        "Mentor",
        "Co-organizer",
        "Sponsor Rep",
      ]) {
        await orgPage
          .getByPlaceholder("Email address")
          .fill("participant@panelist.dev");
        await inviteCard.getByRole("combobox").click();
        await orgPage.getByRole("option", { name: roleLabel }).click();
        await orgPage.getByRole("button", { name: "Invite" }).click();
        await expect(
          inviteCard.getByText(/participant role for this event/i),
        ).toBeVisible();
      }
    } finally {
      await orgCtx.close();
      await coOrgCtx.close();
      await judgeCtx.close();
      await sponsorCtx.close();
      await partCtx.close();
    }
  });

  test("3. Verify simultaneous capabilities (Manage + Judging + Mentoring + Sponsor Track Isolation)", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const partCtx = await browser.newContext({
      storageState: authStatePath("participant"),
    });
    const judgeCtx = await browser.newContext({
      storageState: authStatePath("judge"),
    });
    const sponsorCtx = await browser.newContext({
      storageState: authStatePath("sponsor-rep"),
    });

    const orgPage = await orgCtx.newPage();
    const partPage = await partCtx.newPage();
    const judgePage = await judgeCtx.newPage();
    const sponsorPage = await sponsorCtx.newPage();

    try {
      // Start event (open -> live)
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("button", { name: /Start Event/i }).click();
      await expect(
        orgPage.getByRole("button", { name: "Close Submissions" }),
      ).toBeVisible();

      // Participant creates team, submits to BOTH General Track and Sponsor Track, and requests mentor help
      await partPage.goto(`/events/${eventSlug}`);
      await partPage.getByRole("button", { name: "Create a Team" }).click();
      await partPage.getByPlaceholder("Team name").fill("MultiRole Builders");
      await partPage.getByRole("button", { name: "Create", exact: true }).click();
      await expect(
        partPage.getByText("Your Team: MultiRole Builders"),
      ).toBeVisible();

      await partPage.locator("#subTitle").fill("MultiRole Project");
      await partPage
        .locator("#subDesc")
        .fill("Submitted to General and Sponsor tracks.");
      await partPage
        .locator("#repoUrl")
        .fill("https://github.com/FasterApiWeb/panelist");
      await partPage.locator("label", { hasText: "General Track" }).click();
      await partPage.locator("label", { hasText: "Sponsor Track" }).click();
      await partPage.getByRole("button", { name: "Submit Project" }).click();
      await expect(partPage.getByText("Submission received!")).toBeVisible();

      await partPage
        .getByPlaceholder("What do you need help with?")
        .fill("Need architecture review");
      await partPage
        .getByRole("button", { name: "Request", exact: true })
        .click();
      await expect(
        partPage.getByText("Need architecture review"),
      ).toBeVisible();

      // Close submissions -> Auto-Assign Judges -> Start Judging
      await orgPage.getByRole("button", { name: "Close Submissions" }).click();
      await expect(
        orgPage.getByRole("button", { name: "Start Judging" }),
      ).toBeVisible();
      await orgPage.getByRole("tab", { name: "Judging" }).click();
      await orgPage.getByRole("button", { name: "Auto-Assign Judges" }).click();
      await expect(
        orgPage.getByText(/0 of [1-9]\d* assignments completed/),
      ).toBeVisible();

      await orgPage.getByRole("button", { name: "Start Judging" }).click();
      await expect(
        orgPage.getByRole("button", { name: "Publish Results" }),
      ).toBeVisible();

      // Combo 4 (organizer + judge + mentor): sees Manage CTA + Mentor Queue + Your Assignments simultaneously!
      await orgPage.goto(`/events/${eventSlug}`);
      await expect(orgPage.getByRole("link", { name: "Manage" })).toBeVisible();
      await expect(orgPage.getByText("Mentor Queue")).toBeVisible();
      await expect(
        orgPage.getByText("Need architecture review"),
      ).toBeVisible();
      await expect(
        orgPage.getByRole("heading", { name: "Your Assignments" }),
      ).toBeVisible();
      await expect(orgPage.getByText("MultiRole Project").first()).toBeVisible();

      // Combo 1 (judge + mentor): claims & completes mentor request AND scores assigned submission!
      await judgePage.goto(`/events/${eventSlug}`);
      await expect(judgePage.getByText("Mentor Queue")).toBeVisible();
      await judgePage.getByRole("button", { name: "Claim" }).first().click();
      await expect(judgePage.getByText("In Progress")).toBeVisible();
      await judgePage.getByRole("button", { name: "Done" }).first().click();
      await expect(
        judgePage.getByText("Need architecture review"),
      ).toHaveCount(0);

      await expect(
        judgePage.getByRole("heading", { name: "Your Assignments" }),
      ).toBeVisible();
      await judgePage
        .getByRole("button", { name: "Save Scores" })
        .first()
        .click();
      await expect(judgePage.getByText("Saved!").first()).toBeVisible();

      // Combo 3 (judge + sponsor_rep): ONLY sees Sponsor Track assignment (General Track is hidden!) and scores it
      await sponsorPage.goto(`/events/${eventSlug}`);
      await expect(
        sponsorPage.getByRole("heading", { name: "Your Assignments" }),
      ).toBeVisible();
      await expect(
        sponsorPage.getByText(/Track: Sponsor Track/i),
      ).toBeVisible();
      await expect(
        sponsorPage.getByText(/Track: General Track/i),
      ).toHaveCount(0);
      await sponsorPage
        .getByRole("button", { name: "Save Scores" })
        .first()
        .click();
      await expect(sponsorPage.getByText("Saved!").first()).toBeVisible();
    } finally {
      await orgCtx.close();
      await partCtx.close();
      await judgeCtx.close();
      await sponsorCtx.close();
    }
  });

  test("4. Single canonical 128-bit QR ticket with all role badges + check-in once + multi-role certificates", async ({
    browser,
  }) => {
    const orgCtx = await browser.newContext({
      storageState: authStatePath("organizer"),
    });
    const orgPage = await orgCtx.newPage();

    try {
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("tab", { name: "Check-in" }).click();
      await orgPage.getByRole("button", { name: "Issue All Tickets" }).click();
      await expect(orgPage.getByText(/Issued \d+ tickets/)).toBeVisible();

      // Verify Demo Organizer (organizer + judge + mentor) has strictly 1 QR row with all 3 badges
      const orgTicketRows = orgPage.locator("div.rounded-md.border", {
        hasText: "Demo Organizer",
      });
      await expect(orgTicketRows).toHaveCount(1);
      await expect(
        orgTicketRows.getByText("organizer", { exact: true }),
      ).toBeVisible();
      await expect(
        orgTicketRows.getByText("judge", { exact: true }),
      ).toBeVisible();
      await expect(
        orgTicketRows.getByText("mentor", { exact: true }),
      ).toBeVisible();

      const orgQrCode = (
        await orgTicketRows.locator("code").innerText()
      ).trim();
      expect(orgQrCode).toMatch(/^PNL-[0-9A-F]{32}$/);

      // Verify Demo Judge (judge + mentor), Demo Sponsor Rep (judge + sponsor rep), Demo Co-Organizer (co organizer + sponsor rep)
      for (const attendee of [
        { name: "Demo Judge", badges: ["judge", "mentor"] },
        { name: "Demo Sponsor Rep", badges: ["judge", "sponsor rep"] },
        { name: "Demo Co-Organizer", badges: ["co organizer", "sponsor rep"] },
      ]) {
        const rows = orgPage.locator("div.rounded-md.border", {
          hasText: attendee.name,
        });
        await expect(rows).toHaveCount(1);
        for (const badge of attendee.badges) {
          await expect(rows.getByText(badge, { exact: true })).toBeVisible();
        }
        const code = (await rows.locator("code").innerText()).trim();
        expect(code).toMatch(/^PNL-[0-9A-F]{32}$/);
      }

      // Check-in Demo Organizer once -> succeeds with all 3 roles; second scan -> Already checked in
      await orgPage.getByLabel("Ticket code").fill(orgQrCode);
      await orgPage.getByRole("button", { name: "Check In" }).click();
      await expect(
        orgPage.getByText(/Checked in: Demo Organizer/i),
      ).toBeVisible();

      await orgPage.getByLabel("Ticket code").fill(orgQrCode);
      await orgPage.getByRole("button", { name: "Check In" }).click();
      await expect(orgPage.getByText("Already checked in")).toBeVisible();

      // Verify /tickets for Demo Organizer shows strictly 1 card for this event with all 3 badges
      await orgPage.goto("/tickets");
      const myCards = orgPage.locator("[data-slot='card']", {
        hasText: eventName,
      });
      await expect(myCards).toHaveCount(1);
      await expect(myCards.getByText(orgQrCode)).toBeVisible();
      await expect(
        myCards.getByText("organizer", { exact: true }),
      ).toBeVisible();
      await expect(myCards.getByText("judge", { exact: true })).toBeVisible();
      await expect(myCards.getByText("mentor", { exact: true })).toBeVisible();

      // Issue Organizing, Judging, and Mentoring certificates cleanly for the 3-role user
      await orgPage.goto(`/events/${eventSlug}/manage`);
      await orgPage.getByRole("tab", { name: "Certificates" }).click();

      await orgPage.getByRole("button", { name: "Issue Organizing" }).click();
      await expect(
        orgPage.getByText(/Issued \d+ organizing certificates/i),
      ).toBeVisible();

      await orgPage.getByRole("button", { name: "Issue Judging" }).click();
      await expect(
        orgPage.getByText(/Issued \d+ judging certificates/i),
      ).toBeVisible();

      await orgPage.getByRole("button", { name: "Issue Mentoring" }).click();
      await expect(
        orgPage.getByText(/Issued \d+ mentoring certificates/i),
      ).toBeVisible();
    } finally {
      await orgCtx.close();
    }
  });
});
