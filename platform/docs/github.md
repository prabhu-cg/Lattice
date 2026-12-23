# GitHub (optional)

In a project, choose **GitHub**, give a repository as `owner/name` and a token. Your browser calls `api.github.com` directly.

## Token

Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) limited to the one repository, with **Contents: read and write**, and **Pull requests: read and write** for pull requests. Give it a short expiry. Lattice keeps it in memory and forgets it when you leave the screen. Lattice cannot do more than the token allows, and offers no export when the token has no push access.

## Export

1. Choose the project file, a complete package of the latest release, or the registry file; a branch and a folder.
2. **Review changes** reads the repository and writes nothing. Each file is *new*, *update* (unchanged since Lattice wrote it), *unchanged*, or *edited there* (changed by someone else, or not written by Lattice).
3. Open a pull request (default) or commit to the branch.

Safeguards:

- A file edited there is replaced only if you tick it.
- No file is deleted. Files a previous export had and this one lacks are listed and left.
- A direct commit is a fast-forward only. If the branch moved, or is protected, nothing changes.
- `.git` and `.github` are refused, so no workflow is written.
- A registry file is never written over releases your copy does not have.
- A public repository is flagged before you confirm.

`lattice-manifest.json` in the folder is how Lattice recognises its own files. Without it, everything existing counts as edited.

The commit message includes the release notes. A version tag can be set for direct commits; an existing tag is not moved. For pull requests, tag after merging. A complete package includes `CHANGELOG.md`.

## Import

**Find files** lists `.lattice.json` and `.registry.json` files on the default branch. A project that already exists is imported as a copy. A registry is added, or brought up to date if the file only adds to yours.

## Limits

- One commit holds the whole export; very large packages may exceed GitHub's request limits.
- Repositories too large for GitHub to list completely are refused.
- Tested against a simulated GitHub. Try it on a scratch repository first.
