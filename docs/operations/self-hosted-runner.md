# Self-hosted CI runner

Daromarket uses a dedicated Linux self-hosted runner for Foundation and Security workflows when GitHub-hosted minutes are unavailable or intentionally avoided.

## Runner contract

- OS: Linux x64
- Required labels: `self-hosted`, `linux`, `x64`, `daromarket`
- Node: workflow-controlled from `.node-version`
- Docker: a local daemon plus Docker Compose v2 must be available to the runner user
- Python: workflows provision pinned Python where package installation is required; system `python3` remains available for repository validation
- Runner work directory: managed by GitHub Actions

Workflows must target:

```yaml
runs-on: [self-hosted, linux, x64, daromarket]
```

## Trust boundary

Self-hosted runners execute repository code on infrastructure we control. Pull requests from forks must never execute on this runner. Foundation and Security therefore gate pull-request jobs to branches whose head repository is the Daromarket repository itself.

Do not remove this guard without an explicit security review.

## Secrets

Runner registration tokens are short-lived and must never be committed, logged into repository files, or stored in workflow YAML.

The runner's local GitHub registration credentials live only on the runner host. Interactive GitHub CLI credentials used during bootstrap should be removed after registration.

## Network resilience

The self-hosted runner keeps pnpm registry retries in the runner user's global pnpm configuration to tolerate transient npm registry stalls. Current baseline:

```yaml
fetchRetries: 5
fetchRetryFactor: 2
fetchRetryMintimeout: 10000
fetchRetryMaxtimeout: 120000
fetchTimeout: 300000
```

These are runner-local operational settings and do not change dependency resolution or the lockfile.

## Health checks

On the runner host:

```bash
systemctl status docker
docker version
systemctl list-units 'actions.runner.*'
```

The runner must appear online in GitHub repository settings with the `daromarket` label before merging workflow changes that require it.

## Recovery

If the runner is offline:

1. Confirm the Linux host/WSL distro is running.
2. Confirm Docker is healthy.
3. Restart the `actions.runner.*` systemd service.
4. If GitHub registration is invalid, remove and re-register the runner with a fresh short-lived registration token.
5. Do not fall back to disabling validation gates merely to make checks green.
