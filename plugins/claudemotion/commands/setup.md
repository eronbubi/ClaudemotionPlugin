---
description: Set up this session and folder for Claudemotion video work (checks tools, creates the project)
argument-hint: [short|long|edit|3d|anime] [style]
allowed-tools: Bash(python:*)
---

Set up Claudemotion in the current folder.

1. Run the environment check and show the result:
   `python "${CLAUDE_PLUGIN_ROOT}/skills/claudemotion/scripts/check_env.py"`
   If anything is MISSING, show the fix commands it printed and ask the user before running any install.
2. Create the project (format from the arguments "$ARGUMENTS" if given, otherwise short; `--style` only if the arguments name one, because the style is asked for every film):
   `python "${CLAUDE_PLUGIN_ROOT}/skills/claudemotion/scripts/init_project.py" . --format <format> [--style <style>]`
   It never overwrites existing files.
3. Tell the user in two or three lines: what was checked, what was created, the output folder (from claudemotion.json, default Downloads), and that `/claudemotion:new <idea>` starts a video (`/claudemotion:edit <clips> <idea>` cuts the user's own footage). From now on, sessions in this folder load the Claudemotion rules automatically.
