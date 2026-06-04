# Command Stack Todo

A Manifest V3 Chrome extension for managing daily tasks with two stacks: `Today` and `Backlog`.

The extension is built for quick daily triage. Add tasks with dates, complete them from the popup, drag tasks between stacks, and let unfinished older tasks roll into backlog automatically.

## Install Locally

1. Open Chrome.
2. Go to `chrome://extensions`.
3. Turn on `Developer mode`.
4. Click `Load unpacked`.
5. Select this folder:

   ```text
   C:\Users\nikesahu\Music\chrome_extenstion
   ```

6. Click the puzzle-piece Extensions icon in Chrome's toolbar.
7. Find `Command Stack Todo` and pin it.
8. Click the pinned extension icon to open the popup.

## Core Features

### Two Task Stacks

- `Today` is the main stack for tasks assigned to the current day.
- `Backlog` holds tasks that were not completed by their assigned date.
- Tasks can be moved between the two stacks with the drag handle.

### Date Option

- Every task has a date.
- New tasks default to today's date.
- Use the date picker beside the task input to schedule a task for another day.
- Date chips appear on task rows so you can quickly see when each task belongs.

### Automatic Backlog Rollover

If a task is still incomplete after its assigned date:

- It moves from `Today` to `Backlog`.
- Its original task date is preserved.
- It is marked internally with `backloggedAt`.

Rollover runs in two places:

- When the popup opens.
- On a Chrome alarm while the browser is running.

### Toolbar Badge Count

The extension icon shows the number of incomplete tasks assigned to today.

- `1` to `99` shows the exact count.
- `99+` is shown for very large counts.
- The badge is blank when there are no incomplete tasks for today.

Future-dated tasks do not increase today's badge count.

### Complete And Restore Tasks

- Click the checkbox to complete a task.
- Completed tasks no longer count toward the toolbar badge.
- Click `View completed` to show completed rows.
- Uncheck a completed task to restore it.
- Click `Clear completed` to permanently remove completed tasks.

### Edit And Delete

- Click directly into a task title to edit it.
- Press `Enter` or click away to save the title.
- Use the delete button on a task row to remove it.

### Drag Between Stacks

- Drag a task from `Today` to `Backlog` to manually backlog it.
- Drag a task from `Backlog` to `Today` to bring it back into today's plan.
- Moving a backlog task into `Today` sets its date to today and clears the backlog marker.

## Data Storage

Tasks are stored locally in Chrome using `chrome.storage.local`.

There is no backend, account sync, or cloud storage in this version.

Each task stores:

```text
id
title
stack
date
completed
createdAt
updatedAt
completedAt
backloggedAt
order
```

Dates use local browser time and are stored as `YYYY-MM-DD`.

## File Overview

- `manifest.json`: Chrome extension manifest.
- `popup.html`: Popup structure.
- `popup.css`: Popup visual design.
- `popup.js`: Popup behavior, task storage, drag handling, completion, and rollover-on-open.
- `background.js`: Alarm rollover and toolbar badge maintenance.
- `icons/`: Extension icon assets.

## Troubleshooting

### Extension Loaded But Not Visible

Click the puzzle-piece Extensions icon near Chrome's address bar, find `Command Stack Todo`, and pin it.

### Popup Does Not Update

Go to `chrome://extensions`, find `Command Stack Todo`, and click the reload icon on the extension card.

### Badge Looks Wrong

Open the popup once. The popup runs maintenance and refreshes the badge from saved tasks.

### Extension Is In The Wrong Chrome Profile

Chrome extensions are installed per profile. Make sure you loaded the folder in the same Chrome profile you are using.

## Development Checks

From this folder, these checks should pass:

```powershell
node --check popup.js
node --check background.js
Get-Content -Raw manifest.json | ConvertFrom-Json | Out-Null
```
