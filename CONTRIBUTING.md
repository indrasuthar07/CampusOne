# Working together

Use the existing `main` branch as the shared integration branch. The initial foundation is on the approved `feat/dev-setup` branch. Keep feature branches short-lived: one change, preferably merged within one or two days. Tag reviewed release snapshots; a separate release branch is unnecessary at this stage.

1. Branch from the latest `main` using an agreed `feat/<topic>` or `fix/<topic>` name.
2. Implement a small usable change and run the checks listed in README.
3. Open a pull request into `main` with the problem, change and test results. Request one teammate's review.
4. Merge only after review and passing CI. Resolve conflicts on the feature branch.
5. End each working day with a short demonstration from `main`. Until product features exist, demonstrate the home page, API connection check and tests.

Use direct commit subjects such as `Add request status filters` or `Fix expired session handling`. Keep unrelated changes in separate commits.

Repository settings still need an owner to publish branches and enable required checks/reviews on GitHub. Local branch creation does not enforce a review policy. No remote branches or protection settings are changed by the foundation setup.

`docs/` is intentionally ignored at the project lead's request. Put shared setup, workflow instructions and essential decisions in tracked root files so a clean checkout is usable. Do not force-add private planning documents.

No real student data or credentials belong in commits or fixtures. Keep environment examples empty of secrets. Database migration CI will be added with the first actual migration; the current migration directory is only a placeholder.
