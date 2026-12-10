# First-time setup

This page is for someone new to the code, on a machine with nothing of credo on it. After it you have the tools, the code and its packages, and you have seen the app run once.

You do this once. Each step after the first is a block to copy and paste, with what you will see under it.

## 1. Install the tools

| Tool | Version | What needs it | Where it came from on the machine we use |
| --- | --- | --- | --- |
| git | any recent | Getting the code, and every change of it | The one macOS ships with |
| Node | 26 | Everything written in TypeScript: the app, its scripts and its checks | Homebrew |
| pnpm | 12 | The packages, and every command of the project | Its own install, not Homebrew |
| Go | 1.26 | The two services: the storage and the activity log | Go's own installer, which puts it in `/usr/local/go` |
| ShellCheck | 0.11.0 | Only a change to the scripts that run the machines | Homebrew |
| cfn-lint | 1.46.0 | Only a change to the cloud templates | pip, pinned as `.github/workflows/ci.yml`'s cfn-lint step installs it (Homebrew's is a newer release) |
| Ruby | any | Only a change to the scripts that run the machines | The one macOS ships with |

[The gate](partners/words.md#gate) is the check that must pass before work is accepted; [its steps](../CLAUDE.md#the-gate) say which of them use ShellCheck, cfn-lint and Ruby.

The last column says where each tool came from on the machine the project's owner uses; it is a guide to a source, not a block to paste. Install each from the same kind of source, at the version the table or the list below gives. For the exact install command on your system, ask us; the answer goes on [the questions page](partners/questions.md).

Each exact version is written in the project itself:

```text
Node   the file .node-version, at the project's top
pnpm   the packageManager line of package.json
Go     the toolchain line of services/c-storage/go.mod
ShellCheck and cfn-lint   the steps of .github/workflows/ci.yml that install them (cfn-lint's is the pip pin)
```

Working on [ridge](partners/words.md#ridge), our shared test copy, needs a few more tools. [The operator guide](operator-guide.md#what-the-terminal-needs) lists them.

## 2. Get the code

The project is one bare repository, a copy with no files checked out, and beside it a [worktree](partners/words.md#worktree) for each branch: a folder that holds one branch. The branch [main](partners/words.md#main), which holds only checked code, comes first. Run this from the folder that should hold it. You need access to the repository first, and its address to put in place of the address marker: ask us for both, and the answer goes on [the questions page](partners/questions.md). The address is not written in the repository.

```sh
mkdir credo && cd credo && git clone --bare <address> .bare && git --git-dir=.bare config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*' && git --git-dir=.bare fetch origin && git --git-dir=.bare worktree add main main
```

You will see git copy the repository, then `Preparing worktree (checking out 'main')`. You end in the new `credo` folder, which holds `.bare` and `main`; step 3 starts there.

## 3. Install the packages

Run this from the `credo` folder that step 2 left you in:

```sh
cd main && pnpm install
```

You will see pnpm fetch and link the packages, ending in a summary of what it installed.

## 4. See it work

Bring your own copy of the app up with [step 1 of the quick start](quick-start.md#1-bring-it-up). It ends by printing the address to open and a sign-in for its demo company. After that, the quick start is the page for running that copy day to day.
