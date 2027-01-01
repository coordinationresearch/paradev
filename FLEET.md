# ParaFleet

This branch is [ParaDev](https://github.com/ParadevAI/Paradev) with a stage sidebar for
[Fleet](https://github.com/coordinationresearch/fleet). Fleet's stage hook files each agent session
under the stage it ended its turn in (Grill, Quick, Peek, Review, Done, Running, Scheduled, Parked) by tagging its
workspace and renaming it with a short status tag. This branch reads those tags and names. It is one
commit on top of the upstream release tag in its message, rebuilt for each ParaDev release.

ParaFleet and [Fleet](https://github.com/coordinationresearch/fleet) work best as a duo: Fleet's menu bar shows your
Macs, quotas and battery, and which agents wait on you.

<img src="docs/images/parafleet-window.png" width="100%" alt="The ParaFleet window. On the left, the finished sessions in each project and the ones that wait on you, with a blue dot on each one not opened since its last reply. In the middle, a chat with an agent that fixed duplicate webhooks. On the right, the plan it wrote, as a page with a diagram, six steps and a chart.">

<img src="docs/images/paradev-fleet.png" width="320" alt="The sidebar: two marked sessions under Priority, two under Recent, then each project's sessions in folders by stage, such as Quick, Grill, Review, Done and Running. Closed projects show a count for each stage.">

## Download

[ParaFleet for Apple silicon](https://github.com/coordinationresearch/parafleet/releases/latest/download/ParaFleet-arm64.dmg) is signed and notarized. It never updates itself, so watch this
repository's releases for new versions. This page describes the code here, which can be newer than the download.

To fill the sidebar, install [Fleet's stage hook](https://github.com/coordinationresearch/fleet#stage-hook-see-what-each-session-waits-on).

## What it adds

- **Three sidebars.** By project, the one it starts with, lists the sessions that wait on you in each project. One
  list puts them all together, grouped by what they need. All shows every session. Pick one under View, in the ⋯
  menu beside the app's name.
- **Stage folders.** In All, every project's sessions sit in folders by stage, in one order: Pinned, Quick, Grill,
  Peek, Review, Done, Running, Scheduled, Parked. Your own folders follow, and empty ones stay hidden. In
  Quick, Grill and Review, marked sessions come first, then the newest. Scheduled lists the soonest to wake
  first. Parked was Later, and an older hook's Later folder still reads as Parked.
- **Priority.** Sessions marked 🚨 urgent or ⭐ important also show at the top of the sidebar. ⌃⌥U and ⌃⌥I
  mark the open session, and ⌃⌥P pins it.
- **Recent and Queue.** Recent lists the last five sessions you wrote to. Queue lists every session in the
  order it needs you. View shows or hides them, except Queue in One list, which is that list.
- **Link cards.** A web link on a line of its own in a chat shows a card with its title and picture.
- **Glass.** Settings, Fleet has a Translucency choice from Off to Max.
- **Row height.** Compact, Normal or Detailed, under View or in Settings, Fleet. Detailed adds a second line with
  what each session last asked or reported. It needs a stage hook from January 2027 or later: run its installer again.
- **Search.** ⌘⇧K opens on the sessions you were just in and lists every one that matches, the project you're in first.
  Type > for commands.
- **Counts that stay when closed.** A closed project still shows how many sessions wait in each stage
  ("✋2 🔥1 👀3").
- **Quiet projects out of the way.** Drag a project to Inactive to fade it, or to Hidden to fold it away.
- **Getting around.** ⌘↑ and ⌘↓ step through the rows, Priority, Recent and Queue included,
  and ⌘⇧↑ and ⌘⇧↓ jump between projects. ⌘1 to ⌘9 open a project at its Quick sessions, numbered on the
  project rows while you hold ⌘. Closing a session opens the row beside it.
- **A four-session grid.** ⌘⇧F shows four live terminals from any of your Macs, the sessions that need you
  first. ⌘1 to ⌘4 focus a tile, ⌘Return opens its workspace, and ⌘⇧X skips it until its stage changes. A
  tile you're reading holds its place.
- **A named build beside the official app.** Built with `SUPERSET_WORKSPACE_NAME=fleet`, it gets its own
  profile, data folder, icon and link scheme, serves the official app's local host instead of an empty
  one of its own, takes `paradev://` links, shows no notification banners, and never auto-updates (the
  update feed serves the official app). Sidebar cards that don't need action (promos, release notes,
  hiring) are hidden.

The fork's code lives in `apps/desktop/src/renderer/routes/_authenticated/_dashboard/fleet/` and
`apps/desktop/src/main/lib/named-install/`. Upstream files carry one to three lines each, marked
`Fleet:` or listed in `fleet/utils/touchpoints/touchpoints.test.ts`, which fails when a merge drops one.

## Build

Follow upstream's `DEVELOPMENT.md` to install, then from `apps/desktop`:

```sh
export SUPERSET_WORKSPACE_NAME=fleet DESKTOP_DISPLAY_NAME=ParaFleet NODE_ENV=production
export DESKTOP_NOTIFICATIONS_PORT=51841 CSC_IDENTITY_AUTO_DISCOVERY=false
bun run generate:icons && bun run generate:routes && bun run compile:app
bun run package -- --publish never --config electron-builder.fleet.ts --arm64
```

The app lands in `release/mac-arm64/Paradev Fleet.app`, ad-hoc signed. Set `FLEET_APP_ID` for your own
bundle id, and sign it with your own identity if you want macOS to keep its permissions across builds.

## Check

```sh
cd apps/desktop
bun run typecheck
bun test src/renderer/routes/_authenticated/_dashboard/fleet src/main/lib/named-install
```

## License

MIT, as upstream: see `LICENSE.md`.
