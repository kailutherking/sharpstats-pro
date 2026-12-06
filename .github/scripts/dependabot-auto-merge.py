"""Merge current, green Dependabot pull requests and clean up merged heads."""

import json
import os
from pathlib import Path
import subprocess
from urllib.parse import urlencode


REQUIRED_JOBS = {
    ("CI", "Lint, test and build"),
    ("CI", "Production images"),
    ("CodeQL", "Analyze JavaScript and TypeScript"),
}


def github(*args):
    result = subprocess.check_output(["gh", *args], text=True)
    return json.loads(result)


def is_dependabot(pull, repository):
    head = pull["head"]
    return (
        pull["user"]["login"] == "dependabot[bot]"
        and pull["user"]["type"] == "Bot"
        and (head["repo"] or {}).get("full_name") == repository
        and head["ref"].startswith("dependabot/")
        and pull["base"]["ref"] in {"main", "develop"}
    )


def checks_passed(checks):
    successful_jobs = set()
    vercel_passed = False
    for check in checks:
        if check.get("context"):
            if check.get("state") != "SUCCESS":
                return False
            vercel_passed |= check["context"] == "Vercel"
            continue

        conclusion = check.get("conclusion")
        if check.get("status") != "COMPLETED" or conclusion not in {
            "SUCCESS", "SKIPPED", "NEUTRAL"
        }:
            return False
        if conclusion == "SUCCESS":
            successful_jobs.add((check.get("workflowName"), check.get("name")))

    return vercel_passed and REQUIRED_JOBS.issubset(successful_jobs)


def delete_merged_head(pull, repository):
    if not pull["merged"] or not is_dependabot(pull, repository):
        return

    head = pull["head"]
    query = urlencode({"state": "open", "head": f"{repository.split('/')[0]}:{head['ref']}"})
    if github("api", f"repos/{repository}/pulls?{query}"):
        print(f"Keeping the head of #{pull['number']} because an open PR still uses it.")
        return

    ref = f"refs/heads/{head['ref']}"
    remote = subprocess.check_output(["git", "ls-remote", "--heads", "origin", ref], text=True)
    if remote.strip() != f"{head['sha']}\t{ref}":
        print(f"The merged head of #{pull['number']} is already gone or has moved.")
        return

    subprocess.run(
        [
            "git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential",
            "push", f"--force-with-lease={ref}:{head['sha']}", "origin", f":{ref}",
        ],
        check=True,
    )
    print(f"Deleted the merged head of #{pull['number']}.")


def try_merge(pull, repository):
    if pull["state"] != "open" or pull["draft"] or not is_dependabot(pull, repository):
        return False

    number = pull["number"]
    pull_url = f"repos/{repository}/pulls/{number}"
    head = pull["head"]["sha"]
    base_branch = pull["base"]["ref"]
    pr = github(
        "pr", "view", str(number), "--repo", repository,
        "--json", "state,isDraft,baseRefName,headRefOid,mergeStateStatus,statusCheckRollup",
    )
    if (
        pr["state"] != "OPEN" or pr["isDraft"] or pr["baseRefName"] != base_branch
        or pr["headRefOid"] != head or pr["mergeStateStatus"] != "CLEAN"
        or not checks_passed(pr["statusCheckRollup"])
    ):
        print(f"#{number} is waiting for successful checks or a mergeable head.")
        return False

    base_url = f"repos/{repository}/git/ref/heads/{base_branch}"
    base = github("api", base_url)["object"]["sha"]
    # The checks must cover a head that already includes the current target branch tip.
    comparison = github("api", f"repos/{repository}/compare/{base}...{head}?per_page=1")
    if comparison["status"] != "ahead" or github("api", base_url)["object"]["sha"] != base:
        print(f"#{number} is waiting for an update from {base_branch}.")
        return False

    result = github("api", "--method", "PUT", f"{pull_url}/merge", "-f", f"sha={head}",
                    "-f", "merge_method=squash")
    if not result["merged"]:
        raise RuntimeError(f"GitHub did not merge #{number}: {result['message']}")

    print(f"Merged #{number} at {result['sha']}.")
    delete_merged_head(github("api", pull_url), repository)
    return True


def main():
    repository = os.environ["GITHUB_REPOSITORY"]
    if os.environ["GITHUB_EVENT_NAME"] == "pull_request_target":
        event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
        pull = github("api", f"repos/{repository}/pulls/{event['number']}")
        if event["action"] == "closed":
            delete_merged_head(pull, repository)
        else:
            try_merge(pull, repository)
        return

    pulls = github(
        "api", "--paginate", "--slurp",
        f"repos/{repository}/pulls?state=open&per_page=100",
    )
    for page in pulls:
        for pull in page:
            if try_merge(pull, repository):
                return

    print("No Dependabot pull requests are ready to merge.")


if __name__ == "__main__":
    main()
