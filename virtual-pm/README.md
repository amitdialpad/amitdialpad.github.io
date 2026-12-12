# Workloop: the current Virtual PM pilot

This folder contains the public Workloop site and the [contributor setup guide](contributor-setup.html). Public project snapshots explain the idea; they are not the private project or proof that the complete journey works.

The [private Workloop app](https://workloop-hackathon-amit.netlify.app/) is an invite-only pilot. Amit is the sole member of the active Virtual PM pod in Owners and of the hosted pilot project. Its execution plan has reached revision 2. A real mapped contributor-skill change passed GitHub Actions and appeared in Workloop as **In progress** with a commit link. This proves the repository-observation path for that change, not automatic pod routing or publishing. No second person's account is part of the current test.

## Intended contributor journey

1. Install [Virtual PM Contributor](contributor-setup.html) in Codex or Claude Code once, then continue ordinary project work. The skill does not grant site access or publishing credentials.
2. The project checks the signed-in contributor, Owners membership, source link, and task mapping. Unclear work waits for review. A mapped code push can show **Working**; it never means **Done** by itself.
3. The private Workloop project shows the plan, work, activity, and actual QA result. The Confluence home keeps the deeper plan and verified checkpoints. A permitted pod update and Amit's cross-project Team Updates page should derive from the same checked evidence.

The contributor skill now finds a signed-in member's private Workloop project when exactly one project is bound to the current GitHub repository and watched branch. That check worked with Amit's hosted pilot. It does not infer Owners membership or prove that the Git author is the signed-in person. The existing owner-configured Action records mapped pushes; local previews remain optional and shared publishing still needs its own checks.

## Amit's one-person test drive

1. Sign in to the private Workloop app and open the Virtual PM pilot project. Confirm the revision 2 plan, Amit-only membership, and tasks.
2. Connect the relevant repository and branch in **QA**. Map an exact file or folder prefix to the work it represents. The one-time observer token belongs only in a GitHub Actions secret; the endpoint belongs in an Actions variable. Review the workflow's real QA command before enabling it.
3. Push a real change to a mapped path. Verify the GitHub Actions run and its PASS, FAIL, or NOT RUN report, then verify Workloop shows the commit, Activity, and **Working** state once. No push marks a task Done.
4. Check that Owners membership, Workloop's signed-in event, and the project source agree. Hold anything ambiguous. Read the current Confluence version, add only an audience-safe checkpoint, and read it back without overwriting a human edit.
5. Check the permitted pod and personal updates against the same accepted event. Keep private Workloop details out of the broader Confluence and Team Updates audiences.

The repository-observation check has passed for one real change. Owners-backed automatic routing, unattended Confluence maintenance, and the permitted update pages still need end-to-end proof. The current public [plan and QA setup](agent-setup.md) remains available for existing projects; the Virtual PM contributor pilot does not overwrite it.
