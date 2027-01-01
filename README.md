<div align="center">

<img src="apps/desktop/src/resources/build/icons/icon-fleet.png" width="96" alt="">

# ParaFleet

**Run dozens of coding agents and see which one needs you next.**

A Mac app, forked from [ParaDev](https://github.com/ParadevAI/Paradev).

[**Download for Mac**](https://github.com/coordinationresearch/parafleet/releases/latest/download/ParaFleet-arm64.dmg) &nbsp;&bull;&nbsp; [What it adds](FLEET.md) &nbsp;&bull;&nbsp; [Fleet](https://github.com/coordinationresearch/fleet) &nbsp;&bull;&nbsp; [ParaDev](https://paradev.com)

<img src="docs/images/parafleet-window.png" width="100%" alt="The ParaFleet window. On the left, the finished sessions in each project and the ones that wait on you, with a blue dot on each one not opened since its last reply. In the middle, a chat with an agent that fixed duplicate webhooks. On the right, the plan it wrote, as a page with a diagram, six steps and a chart.">

</div>

## What it does

- **Sorts sessions by what they need.** Each project lists its agents under Quick (one short answer), Grill
  (several questions), Review (finished work), Done and Running, with how long each has waited.
- **Puts the next one on top.** Priority has the sessions you marked, Recent the last ones you wrote to, and
  Queue every open question in the order to answer them.
- **Shows a session as a chat or a terminal.** Switch between them at any time, for Claude Code and Codex.
- **Opens pages beside the chat.** An agent's plan or report opens as an HTML page in the right sidebar.
- **Shows four sessions at once.** ⌘⇧F opens a grid of live terminals, the ones that need you first.

[FLEET.md](FLEET.md) has the full list, the shortcuts and how to build it.

## ParaFleet and Fleet work best as a duo

<table>
<tr>
<td width="50%" valign="top">

**ParaFleet, where your agents run**

Our build of ParaDev. Its sidebar sorts every session by what it waits on, using Fleet's [stage hook](https://github.com/coordinationresearch/fleet#stage-hook-see-what-each-session-waits-on).

[**Download ParaFleet**](https://github.com/coordinationresearch/parafleet/releases/latest/download/ParaFleet-arm64.dmg)

</td>
<td width="50%" valign="top">

**[Fleet](https://github.com/coordinationresearch/fleet), in your menu bar**

Shows how your Macs, quotas and battery are doing, and which agents wait on you.

[**Download Fleet**](https://github.com/coordinationresearch/fleet/releases/latest/download/Fleet.dmg) · [See the repo](https://github.com/coordinationresearch/fleet)

</td>
</tr>
</table>

Both are free, for Apple silicon Macs. See them at [fleet.coordination.inc](https://fleet.coordination.inc).

<a href="https://github.com/coordinationresearch/fleet"><img src="https://raw.githubusercontent.com/coordinationresearch/fleet/main/docs/images/fleet.jpg" width="100%" alt="Fleet's four menu bar items with their popovers open: Pipeline, Macs, Quotas and Battery."></a>

## Get started

1. [Download ParaFleet](https://github.com/coordinationresearch/parafleet/releases/latest/download/ParaFleet-arm64.dmg) for a Mac with Apple silicon, and sign in with your ParaDev account.
2. Install [Fleet's stage hook](https://github.com/coordinationresearch/fleet#stage-hook-see-what-each-session-waits-on), which sorts your sessions.

## Built on ParaDev

<a href="https://paradev.com"><img width="100%" alt="ParaDev, the open-source workspace for Claude Code, Codex, and any coding agent" src="apps/marketing/public/images/readme/banner.gif"></a>

ParaFleet is a fork of **[ParaDev](https://github.com/ParadevAI/Paradev)**, and most of what you use in it is ParaDev:
the workspaces, worktrees, terminals, diff viewer, browser, command line and cloud. Huge thanks to the ParaDev team and
[everyone who contributes to it](https://github.com/ParadevAI/Paradev/graphs/contributors) for building it in the open.
Go [star ParaDev](https://github.com/ParadevAI/Paradev), and [get their app](https://paradev.com) if you want it on
Linux or your phone. Its README is in [PARADEV.md](PARADEV.md).

ParaFleet is a separate project, so please don't send its bugs to the ParaDev team.

## License

[MIT](LICENSE.md), the same as ParaDev.
