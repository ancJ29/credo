# Make a new environment, from nothing

This page is for the person who owns credo's accounts, sitting at a terminal (the window where you type commands). After it you have a new environment: a whole working copy of credo on AWS, Amazon's cloud, with its own address, its own machine and its own alarms. You also know how to run it day to day and how to take it down.

The page starts from nothing. Where an earlier environment has already made something, the step shows you how to see that it is there, and how to make it if it is not. Do the steps in order, one at a time, and go on only when you see what the step says you will see.

**How long.** About two hours. Half of it is waiting.

## Your values

The commands below are written for an example: an environment called fjord in Amazon's Thailand Region (ap-southeast-7). A Region is one of Amazon's groups of data centres.

On the docs site this table has a box on each line. Type your value once, and every command on the page takes it, also when you press its copy button. What you type stays in this browser tab, is sent nowhere, and is gone when you close the tab. A value of the wrong shape is not used, and the box says why. No box asks for a password or a secret key: never type one on this page.

The page opens with the example filled in. If you empty a box, or type a value of the wrong shape, the commands show words in capitals in its place, such as `YOUR-ENVIRONMENT`. Fill the box before you copy a command.

Where you see no boxes (on GitHub, for example), put your value yourself in place of the words in the second column, in every command. The `ops/` commands stop at a value that is still in capitals, and change nothing. Other commands may not stop, so read a command before you run it.

| Your value | In the commands | What it is |
| --- | --- | --- |
| Environment | `fjord` | Its name: small letters, digits and hyphens, starting with a letter |
| Region | `ap-southeast-7` | The Region's code |
| Domain | `YOUR-DOMAIN` | The environment's own web name, such as `fjord.example.com`. Every company opens under it |
| Certificate | `YOUR-CERTIFICATE` | The long name that Step 9 prints |
| Slack workspace | `YOUR-WORKSPACE-ID` | Starts with `T`. Step 7 shows it |
| Slack channel | `YOUR-CHANNEL-ID` | Starts with `C` or `G`. Step 8 shows it |

## Before you start

**The code.** You need the credo folder, made as [the first-time setup](../first-time-setup.md) says. It holds a folder named `main`. Open one terminal, go into that `main` folder, and stay there: every command on this page runs from it.

Check that you are in the right place:

```sh
git rev-parse --abbrev-ref HEAD && ls ops/stack.sh
```

What you will see: `main`, then `ops/stack.sh`.

**The tools.**

```sh
bash -c 'for t in aws gh jq git ssh ssh-keygen node pnpm dig; do command -v "$t" >/dev/null || echo "missing: $t"; done; echo checked'
```

What you will see: `checked` alone. A line `missing: …` names a tool to install first. `aws` is Amazon's command line, version 2; `gh` is GitHub's.

**The packages.**

```sh
pnpm install --frozen-lockfile
```

What you will see: a short summary that ends in `Done`.

**The checking tool.** Step 23 uses Bruno, and only this version.

```sh
npm install -g --ignore-scripts @usebruno/cli@4.2.0
```

What you will see: npm says it added or changed packages.

**Signed in to AWS,** in this same terminal, as somebody who may manage the account.

```sh
aws sts get-caller-identity >/dev/null && echo "signed in"
```

What you will see: `signed in`. If not, sign in the way you usually do, then run it again. Your sign-in can end while you work; a step that says there is no session needs only this.

**Signed in to GitHub,** as an admin of the repository.

```sh
gh api "repos/{owner}/{repo}" --jq .permissions.admin
```

What you will see: `true`. If it asks you to sign in, run `gh auth login`.

**The domain is kept in Cloudflare.** Fill in the Domain box first.

```sh
dig YOUR-DOMAIN SOA +noall +answer +authority
```

What you will see: a line that starts with the name your domain sits under (such as `example.com.`) and holds `ns.cloudflare.com`. If it names another company, the records in Steps 10 and 14 are added there instead. If nothing is printed, the name is not registered yet.

**Two other sign-ins, in the browser:** Cloudflare, and Slack as somebody who may add apps.

**When a command goes wrong.** Each `ops/` command writes everything it says to a file in the credo folder's `logs` folder. The last line is `== exit 0` when it worked. If it is another number, read upwards to the first line that starts with `RED` or `error:`; it says what is wrong and what to do. Unless a step says otherwise, you mend that and run the same command again: a command that has already done its work sees it, and does no harm.

## The code that knows the environment

### Step 1. Send the checked code to GitHub

The commands refuse to run unless your `main` folder is exactly what GitHub holds. This sends it. It deploys nothing.

```sh
git push origin main
```

What you will see: `main -> main`, or `Everything up-to-date`. About ten seconds. GitHub may also print `remote: Bypassed rule violations`: that is your own right as an admin, and not an error.

If it says `rejected`, GitHub holds newer code: run `git pull --ff-only origin main`, then the push again.

### Step 2. See that the environment is in credo's three lists

```sh
grep -E '^(INVENTED_ENVS|ENV_REGIONS|DEPLOY_ENVS)=' ops/lib.sh
```

What you will see: three lines. `fjord` stands in all three, and the middle one says `fjord=ap-southeast-7`.

If the name is missing, stop here. Adding it is a small change to the code (`ops/lib.sh`), which is checked and reaches `main` like any other. The first list means "holds invented companies only". An environment meant for real companies is never put there, and this page is not for it.

### Step 3. See that the code passed its checks

```sh
gh run list --workflow ci.yml --branch main --limit 1
```

What you will see: one line with a green tick, or `completed  success`. While it still runs, wait and ask again; it takes up to 20 minutes, and Steps 4 to 20 do not wait for it.

A red cross means the code has a fault. It is mended in the code, not here: nothing is deployed until this is green.

## Once for the AWS account and the repository

An earlier environment has usually made what Steps 5 to 7 make. Do the steps all the same: each one looks first.

### Step 4. Switch the Region on

Amazon keeps its newer Regions switched off until you ask.

```sh
aws account get-region-opt-status --region-name ap-southeast-7 --query RegionOptStatus --output text
```

What you will see: `ENABLED` or `ENABLED_BY_DEFAULT`: go to Step 5. If it says `DISABLED`, switch it on. This costs nothing by itself:

```sh
aws account enable-region --region-name ap-southeast-7
```

What you will see: nothing. Then run the first command again until it says `ENABLED`. Amazon says this takes a few minutes for most accounts and sometimes several hours.

### Step 5. Let GitHub sign in to AWS

GitHub deploys credo without any stored key: AWS trusts GitHub's own signed notes. That trust is made once for the whole account.

```sh
CREDO_REGION=ap-southeast-7 bash ops/stack.sh github
```

What you will see: `found already there`, when an earlier environment made it, or `stack credo-github: CREATE complete`. Then `== exit 0`. About a minute.

### Step 6. Guard the branches that deploy

A push of the branch `deploy/fjord` deploys the environment, so only an admin may move such a branch. One rule on GitHub covers every environment. Look for it:

```sh
gh api "repos/{owner}/{repo}/rulesets" --jq '.[] | [.name, .enforcement] | @tsv'
```

What you will see: a line `deploy: only the owner moves it   active`: go to Step 7. If there is no such line, make it:

```sh
gh api -X POST "repos/{owner}/{repo}/rulesets" --input ops/deploy-ruleset.json --jq '[.name, .enforcement] | @tsv'
```

What you will see: that same line.

### Step 7. Let AWS speak in your Slack workspace

In the browser, in AWS's console, open **Amazon Q Developer in chat applications**.

- If your Slack workspace is already listed under the configured clients, open it.
- If it is not: in Slack, choose **Automations** (or **More**, then **Automations**), **Browse Apps Directory**, find **Amazon Q Developer in chat applications**, choose **Add**. Then, back in AWS's console, under **Configure a chat client** choose **Slack**, then **Configure**. On Slack's page pick your workspace at the top right and choose **Allow**.

What you will see: the **Workspace details** page, with the workspace's ID, which starts with `T`. Copy it into the box **Slack workspace**. Make no channel configuration here; Step 13 makes it.

## The environment's own things

### Step 8. Make its Slack channel

In Slack, make a new **private** channel for this environment's alarms, for example `credo-fjord-alarms`. In the channel, type `/invite @Amazon Q`, then choose **Invite Them**. Then right-click the channel and choose **Copy Link**: the ID is the end of the link and starts with `C` or `G`. Copy it into the box **Slack channel**.

What you will see: Slack says that Amazon Q joined the channel.

### Step 9. Ask for the certificate

The certificate is what lets browsers show the padlock on every address under your domain. It is always made in `us-east-1`, whatever the environment's Region, because Amazon's web front takes it from there alone. It is free.

```sh
aws acm request-certificate --region us-east-1 --domain-name '*.YOUR-DOMAIN' --validation-method DNS --query CertificateArn --output text
```

What you will see: one long name that starts with `arn:aws:acm:us-east-1:`. Copy it into the box **Certificate**. Run this once: a second run asks for a second certificate.

### Step 10. Prove the domain is yours

Amazon asks for one record in your domain's settings. Print it:

```sh
aws acm describe-certificate --region us-east-1 --certificate-arn 'YOUR-CERTIFICATE' --query 'Certificate.DomainValidationOptions[0].ResourceRecord' --output table
```

What you will see: a small table with a `Name`, a `Type` of `CNAME`, and a `Value`. If it is empty, wait ten seconds and run it again.

In Cloudflare, open your domain, then **DNS**, and add a record: type `CNAME`, the table's `Name` as its name, the table's `Value` as its target, and **Proxy status** set to **DNS only** (the grey cloud). Save it, and leave it there for good: Amazon renews the certificate with it.

What you will see: the record in Cloudflare's list, with a grey cloud.

### Step 11. Wait for the certificate

```sh
aws acm describe-certificate --region us-east-1 --certificate-arn 'YOUR-CERTIFICATE' --query Certificate.Status --output text
```

What you will see: `PENDING_VALIDATION` at first, then `ISSUED`, usually within some minutes. Run it again until then. If it still waits after half an hour, look at the record of Step 10: an orange cloud there is the usual cause.

### Step 12. Make the Region's network

One private network holds every environment of a Region. It is made once a Region. Look at what will be made:

```sh
CREDO_REGION=ap-southeast-7 bash ops/stack.sh network --plan
```

What you will see: a list of lines that start with `Add`, or `no changes` when an earlier environment made it. Then `--plan: … nothing changed` and `== exit 0`. About a minute. After `no changes`, go to Step 13. Otherwise make it:

```sh
CREDO_REGION=ap-southeast-7 bash ops/stack.sh network
```

What you will see: `stack credo-network: CREATE complete`, then `internet gateways on the VPC: 0` (nothing in it can be reached from the internet), then `== green` and `== exit 0`. About 5 minutes.

If it says that no zone offers `t4g.nano`, Amazon has no machine of our size in that Region: stop, and choose another Region.

### Step 13. Make the environment

A [stack](words.md#stack) is everything one environment is made of, made and removed together. Look at it first:

```sh
CREDO_DOMAIN='YOUR-DOMAIN' CREDO_CERTIFICATE_ARN='YOUR-CERTIFICATE' CREDO_SLACK_WORKSPACE_ID='YOUR-WORKSPACE-ID' CREDO_SLACK_CHANNEL_ID='YOUR-CHANNEL-ID' bash ops/stack.sh env fjord --plan
```

What you will see: near the top `ap-southeast-7 is ENABLED`, then a long list in which every line starts with `Add`, then `nothing changed` and `== exit 0`. About a minute. A line that starts with `Modify` in the plan means that an environment of this name already exists: stop.

Now make it:

```sh
CREDO_DOMAIN='YOUR-DOMAIN' CREDO_CERTIFICATE_ARN='YOUR-CERTIFICATE' CREDO_SLACK_WORKSPACE_ID='YOUR-WORKSPACE-ID' CREDO_SLACK_CHANNEL_ID='YOUR-CHANNEL-ID' bash ops/stack.sh env fjord
```

What you will see, in this order: `stack fjord: CREATE complete`; a line `Watch = alarms reach Slack`; a line `DistributionName =` with a name that ends in `cloudfront.net` (keep it for the next step); `arch: aarch64`, the new machine answering; `environment fjord admits branches: deploy/fjord`; then `== green` and `== exit 0`. About 5 to 10 minutes.

- **It says the stack is in `ROLLBACK_COMPLETE`:** making it failed and Amazon cleaned up after itself. The lines above name what failed. Mend that, delete the empty stack in AWS's console (**CloudFormation**, the stack `fjord`, **Delete**), then run the command again. An empty bucket whose name starts with `fjord-copybucket-` can stay behind; it is harmless.
- **It says the box never answered:** the machine was slow to start. Run the same command again.
- **`RED  the box's private address is in this log`:** not a key. Remove that address from the log file; nothing else is needed.

From now on Slack may say that **the watch has gone silent**. That is right: the app is not there yet. It says all is well again after Step 21.

### Step 14. Point the domain at it

In Cloudflare, open your domain, then **DNS**, and add a record: type `CNAME`, name `*.YOUR-DOMAIN`, target the `cloudfront.net` name of Step 13, **Proxy status** set to **DNS only** (the grey cloud). Then ask for an address nobody made:

```sh
dig +short probe.YOUR-DOMAIN
```

What you will see: the `cloudfront.net` name, then some numbers. If nothing comes, wait a minute and ask again. If only numbers come, the cloud is orange: set it to **DNS only**.

### Step 15. Make the place for delivery photos

Drivers' photos are kept in Cloudflare's storage, R2, one bucket (one named store) for each environment.

In Cloudflare, open **R2**, choose **Create bucket**, name it `credo-fjord-photos`, leave the location automatic, and create it.

What you will see: the bucket in the list, empty.

### Step 16. Let the app's pages send photos to it

In the bucket, open **Settings**, find **CORS policy**, choose **Add CORS policy**, open the **JSON** tab, put this in and save:

```json
[{ "AllowedOrigins": ["https://*.YOUR-DOMAIN"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["content-type"] }]
```

What you will see: the rule listed with your domain in it.

### Step 17. Make the bucket's key

In Cloudflare, open **R2**, **Manage API tokens**, and create one: **Object Read & Write**, for this bucket only.

What you will see: a page with the key's ID, its secret, and the S3 address. Cloudflare shows them once. Leave that page open for the next step. Paste them nowhere but into the terminal's questions there.

### Step 18. Put the key on the machine

```sh
bash ops/photo-store.sh fjord
```

It asks for four things, one at a time: the S3 address (starts with `https://`), the bucket's name, the key's ID, the key's secret. Nothing you type is shown.

What you will see: `photo-store.env: written, mode 600`, then `the bucket lets a company's page send a photo`, then `== green` and `== exit 0`. Under a minute. You can now close Cloudflare's page.

If it is red about the bucket's rule, look at Step 16. If it says the bucket refuses the key, make a new key (Step 17) and run this again.

### Step 19. Give the console its two links

The operator's console shows a link to these docs and one to the walks page (the pictures of every screen). Each command asks for an address, which it calls your secret and does not show; paste it and press Enter. The docs' address is the one of this site, `https://credo-docs.pages.dev`; the walks page's is the one you open it at.

```sh
gh secret set DOCS_URL --env fjord
```

```sh
gh secret set WALKS_URL --env fjord
```

What you will see: `Set Actions secret …` after each. A link you do not set is simply not drawn.

## The first release

### Step 20. See the branch door before you use it

```sh
gh api "repos/{owner}/{repo}/environments/fjord/deployment-branch-policies" --jq '.branch_policies[].name'
```

What you will see: `deploy/fjord`, and nothing else. Look also at Step 3 once more: its line must be green now.

### Step 21. Deploy

This is the press that puts credo on the new environment.

```sh
git fetch origin && git push origin origin/main:refs/heads/deploy/fjord
```

What you will see: `[new branch]  origin/main -> deploy/fjord`. GitHub may also print `remote: Bypassed rule violations`: that is your own right as an admin, and not an error. Then watch it:

```sh
run=$(gh run list --workflow deploy.yml --branch deploy/fjord --limit 1 --json databaseId,createdAt,status --jq '.[] | select(.status != "completed" or (.createdAt | fromdateiso8601) > now - 120) | .databaseId') && if [ -n "$run" ]; then gh run watch "$run" --exit-status; else echo "the new run is not listed yet: wait ten seconds and run this again"; false; fi
```

What you will see: two jobs, `gate` then `deploy`, each step getting a tick, and `completed with 'success'`. About 10 minutes.

The command watches only a run that is still going, or one started in the last two minutes, so it never shows you an earlier result as the new one. If it prints `the new run is not listed yet`, wait ten seconds and run it again. If it still says so after a minute, the run may have ended already. This shows the newest run and how it ended; check that its time is the time of your push:

```sh
gh run list --workflow deploy.yml --branch deploy/fjord --limit 1
```

What you will see: one line. A green tick, or `success`, means it worked; a red cross, or `failure`, means it did not.

If it ends red, read why:

```sh
gh run view "$(gh run list --workflow deploy.yml --branch deploy/fjord --limit 1 --json databaseId --jq '.[0].databaseId')" --log-failed
```

- **Red at the gate:** nothing was touched. It names the reason: most often the checks of Step 3 are not green.
- **Red at "Take the deploy role":** Step 5 or Step 13 is not whole. Run Step 5, then Step 13's last command, then press the deploy again as in "Day to day".
- **Red at "Check", about the photo store:** Step 18 is not done.
- **Red at "Check", about a company's own address:** the record of Step 14 is missing.
- **Anything else red** is a fault in the code or the environment. It is not repeated in the hope that it passes: it is read and mended.

### Step 22. Open the front page

```sh
curl -sS -o /dev/null -w '%{http_code}\n' https://app.YOUR-DOMAIN/
```

What you will see: `200`. Open `https://app.YOUR-DOMAIN/` in a browser too: credo's front page, with the padlock.

### Step 23. Check the whole environment yourself

The deploy has run this check already. You run it once from here, so that you know your own terminal can.

```sh
bash ops/check.sh fjord
```

What you will see: many lines that start with `ok`, then `== green` and `== exit 0`. About 3 minutes. It makes a throwaway company, signs in as it, and deletes it.

### Step 24. Make the first operator

The [operator](words.md#operator) is the person who adds companies.

```sh
bash ops/operator.sh fjord
```

What you will see: one link, shown once on your terminal and written nowhere. It starts with `https://operator.YOUR-DOMAIN/operator/join`. Open it within a day, on the device you will use, and make your [passkey](words.md#passkey) (your fingerprint, your face or the device's PIN in place of a password).

If the link was lost, run `bash ops/operator.sh fjord --replace` for a new one.

### Step 25. Make one company, end to end

In the console, choose **Thêm công ty** and add an invented company. Then open `https://<its code>.YOUR-DOMAIN/login` and sign in as `root` with the password you gave it, or the one the console showed.

What you will see: the company's own first page. This is the proof that the whole road works: the address, the front, the server and the store.

### Step 26. Ring one alarm

```sh
bash ops/fire-alarm.sh fjord calls
```

What you will see: a line every 30 seconds, then `== verdict:` saying that the alarm changed to ALARM, and `== exit 0`. About 2 minutes, 9 at most. **Look in the Slack channel:** one message from Amazon Q that starts with `fjord:`. It says all is well again some 15 to 20 minutes later.

The verdict green and no message in Slack: Amazon Q is not in the channel. Do Step 8's invitation again, wait until the alarm is well again, then ring it once more.

### Step 27. Let it sleep at night

The machine can stop itself at 22:00 and start again at 9:00, Vietnam's time. While it sleeps the app says that the service is unavailable for the moment. Leave this step out if somebody needs it at night.

```sh
bash ops/stack.sh env fjord --night on
```

What you will see: four lines that start with `Add` (a schedule, its group, its role and one alarm), and three that start with `Modify` and end in `replacement=False` (`WatchSchedule`, `AlarmWatchSilent` and `AlarmBox`: the watch and two alarms learn the night's hours), with indented lines under them. No line starts with `Remove`. Then `ok   no removal and no replacement`, `== green` and `== exit 0`. About 5 minutes. Then deploy once more, which switches on the machine's own timer:

```sh
gh workflow run deploy.yml --ref deploy/fjord
```

What you will see: a line saying the run was created. Watch it with Step 21's watch command until it is green. **The environment is complete.**

## Day to day

**Send new code to it.** Once `main` on GitHub holds the code and its checks are green, use Step 21's push, then its watch command. The push is refused when it would go back to older code; never force it.

**Deploy the same code again,** after Step 18 or a change to the environment itself, then watch it with Step 21's watch command:

```sh
gh workflow run deploy.yml --ref deploy/fjord
```

**Check it,** at any time the machine is awake:

```sh
bash ops/check.sh fjord
```

**Wake it at night.** A deploy wakes it by itself.

```sh
bash ops/night.sh fjord start
```

What you will see: `box home started; c-storage answers`, then `== green`. About 3 minutes.

**Put it to sleep now.**

```sh
bash ops/night.sh fjord stop
```

What you will see: `proved`, which means that the safety copy holds the last change, then the machine's state, `stopped`. About 2 minutes. With the night of Step 27 on, it starts by itself at 9:00; without it, only the command above starts it.

**An alarm rings.** Run the check first. [The watch](../../ops/README.md#the-watch) says what each alarm means.

**Anything else** (a key to replace, records to put back) is in [the operator guide](../operator-guide.md) and [the runbook](../../ops/README.md). Put your environment's name where they say `ridge`.

## Take it down

**This cannot be undone.** Every company, order and photo record on it goes, and the operator with them. One snapshot of the records disk stays, which no command here brings back.

```sh
bash ops/destroy.sh fjord
```

What you will see: a list of everything it found, then a question. Type `fjord` to go on; anything else stops it with nothing changed. It then deletes piece by piece, reads each back as gone, and ends `== verdict: fjord is destroyed, deploy.yml stays on for ridge` (the names after `for` are the other environments GitHub still deploys; with none, it says `deploy.yml is off`) and `== exit 0`. About 5 minutes. If it stops part way, run it again: it goes on from there.

**To have it back, empty:** the remake builds c-storage, the server, on your computer, which needs two more tools than a first run. Check for them:

```sh
bash -c 'for t in go make; do command -v "$t" >/dev/null || echo "missing: $t"; done; echo checked'
```

What you will see: `checked` alone. A line `missing: …` names a tool to install first. Then:

```sh
CREDO_DOMAIN='YOUR-DOMAIN' CREDO_CERTIFICATE_ARN='YOUR-CERTIFICATE' CREDO_SLACK_WORKSPACE_ID='YOUR-WORKSPACE-ID' CREDO_SLACK_CHANNEL_ID='YOUR-CHANNEL-ID' bash ops/remake.sh fjord
```

What you will see: it makes the environment, releases to it, and stops red at its check, about 15 minutes in. That is expected: the new machine has no photo key and the domain still points at the old front. Do Step 14 with the new `cloudfront.net` name (change the record's target), then Step 18, then run the same command again. Now it ends `== green` and `== exit 0`. Then do Step 24, and Step 27 if it is to sleep at night.

Last, deploy once from GitHub. The remake built the app on your computer, which does not have the two links of Step 19; this deploy brings them back. First send the newest code, so that the deploy cannot go back to older code:

```sh
git fetch origin && git push origin origin/main:refs/heads/deploy/fjord
```

What you will see: `origin/main -> deploy/fjord`, which has started a deploy: go on to the watch below. Or `Everything up-to-date`, which has started nothing: start the deploy yourself:

```sh
gh workflow run deploy.yml --ref deploy/fjord
```

What you will see: a line saying the run was created. Now watch it:

```sh
run=$(gh run list --workflow deploy.yml --branch deploy/fjord --limit 1 --json databaseId,createdAt,status --jq '.[] | select(.status != "completed" or (.createdAt | fromdateiso8601) > now - 120) | .databaseId') && if [ -n "$run" ]; then gh run watch "$run" --exit-status; else echo "the new run is not listed yet: wait ten seconds and run this again"; false; fi
```

What you will see: as in Step 21, ending in `completed with 'success'`. About 10 minutes. The console then shows both links again.

**If it is gone for good,** these stay and are removed by hand:

1. In Cloudflare: the two DNS records, the photo bucket and its key.
2. In AWS's console: the certificate (in `us-east-1`), and the snapshot of the records disk (**EC2**, **Snapshots**, in the environment's Region).
3. On GitHub: the environment (**Settings**, **Environments**) and the branch `deploy/fjord`.
4. In Slack: the channel.
5. In the code: the name in the last list of Step 2, `DEPLOY_ENVS`, so that nothing can be deployed to it. It may stay in the other two.

Leave the network, GitHub's sign-in (Step 5) and the branch rule (Step 6): other environments stand on them.
