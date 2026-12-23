# Collaboration

Open a project and choose **Share**. You sign in there, name a team the first time, and the project is shared. The home screen labels each project *Only on this computer* or *Shared with* a team, and lists team projects not yet on this computer. **Teams** holds people, plan and settings. In the database a team is an organisation.

A cloud project opens as an ordinary local copy, so the whole editor works on it, offline too. **Sync** on the Share screen:

1. reads the latest cloud revision;
2. merges it with your copy, using the last synced copy as the common ancestor;
3. asks you about anything both sides changed differently, and saves nothing until you choose;
4. validates the result, and saves it on top of the revision it merged with. If someone saved in between, it merges again.

This is shared editing by saving and merging, not live cursors.

## Roles

| | Owner | Admin | Editor | Reviewer | Viewer |
|---|---|---|---|---|---|
| Read | ✓ | ✓ | ✓ | ✓ | ✓ |
| Comment | ✓ | ✓ | ✓ | ✓ | |
| Edit, request review | ✓ | ✓ | ✓ | | |
| Approve | ✓ | ✓ | | ✓ | |
| Publish, manage people and workspaces, export, audit log | ✓ | ✓ | | | |
| Billing, delete team | ✓ | | | | |

An approval applies to one revision; any later save needs a new one. Nobody can approve a revision they saved or asked to have reviewed. Teams can turn the approval requirement off.

Cloud releases never change once published. They are separate from the [local registry](registry.md).

History keeps the last 200 saves of each project. Restoring loads an old revision into your copy; syncing makes it the newest.

## Plans

| Plan | Workspaces | Projects | People |
|---|---|---|---|
| Free | 1 | 3 | 3 |
| Team | 10 | 100 | 25 |
| Business | 100 | 1000 | 500 |

The numbers live in the `plans` table. Lowering a plan never deletes anything; it only stops new additions. The local app has no limits.
