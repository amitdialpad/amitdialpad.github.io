# Workloop: the current Virtual PM pilot

This folder contains the public Workloop site and the [contributor setup guide](contributor-setup.html). Public project snapshots explain the idea; they are not the private project or proof that the complete journey works.

The [private Workloop app](https://workloop-hackathon-amit.netlify.app/) is an invite-only pilot. The first test used Amit's account and the revision 2 plan. A real mapped change passed GitHub Actions and appeared in Workloop as **In progress** with a commit link. This proves the repository-observation path for that change, not automatic personal attribution, pod routing, or publishing. Josh's pairing test is being prepared; he needs verified Owners pod membership and private Workloop access before testing with his account.

## Intended contributor journey

1. Install [Virtual PM Contributor](contributor-setup.html) in Codex or Claude Code once, then continue ordinary project work. The skill does not grant site access or publishing credentials.
2. The project checks the signed-in contributor, Owners membership, source link, and task mapping. Unclear work waits for review. A mapped code push can show **Working**; it never means **Done** by itself.
3. The private Workloop project shows the plan, work, activity, and actual QA result. The Confluence home keeps the deeper plan and verified checkpoints. A permitted pod update and Amit's cross-project Team Updates page should derive from the same checked evidence.

The contributor skill now finds a signed-in member's private Workloop project when exactly one project is bound to the current GitHub repository and watched branch. That check worked with Amit's hosted pilot. It does not infer Owners membership or prove that the Git author is the signed-in person. The existing owner-configured Action records mapped pushes; local previews remain optional and shared publishing still needs its own checks.

## Contributor test and project checks

1. The project owner grants the contributor Owners pod and private Workloop project access. The contributor installs the skill, runs `connect` from the project repository, signs in, and checks that the correct project appears without choosing a pod.
2. The contributor makes one real change in a watched path and pushes it. Workloop should show the source link, **Working** state, and actual QA result. A push never marks a task Done or proves who authored the code.
3. The project owner verifies the repository and branch mapping in **QA**. The observer token stays in a GitHub Actions secret; its endpoint stays in an Actions variable. The owner reviews the actual QA command before enabling it. Contributors do not need publishing credentials.
4. The trusted worker checks current Owners membership, Workloop's signed-in event, source, and task mapping. It holds ambiguity. It reads the current Confluence version, writes only an audience-safe checkpoint, and reads it back without overwriting a human edit.
5. The worker checks permitted pod and personal updates against the same accepted event. Private Workloop details stay out of the broader Confluence and Team Updates audiences.

The repository-observation check has passed for one real change. A second person's access and work have not yet been verified. GitHub account linking and a signed workflow for push-initiator attribution are not live. Owners-backed personal routing and unattended Confluence and update-page maintenance still need end-to-end proof. The current public [plan and QA setup](agent-setup.md) remains available for existing projects; the Virtual PM contributor pilot does not overwrite it.
