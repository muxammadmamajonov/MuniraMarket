# Launch

| Checklist                                                | Owner                     | When                                |
| -------------------------------------------------------- | ------------------------- | ----------------------------------- |
| [launch-checklist.md](launch-checklist.md)               | engineering + operator    | before the first production deploy  |
| [device-uat-checklist.md](device-uat-checklist.md)       | QA / team on real devices | on staging, then once on production |
| [legal-content-checklist.md](legal-content-checklist.md) | business owner + lawyer   | before the storefront goes public   |

Status documents (read `roadmap.md` first; it is the canonical P0/P1/P2 list):

| Document                                                                                     | Role                                                                |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [roadmap.md](roadmap.md)                                                                     | canonical status and next steps                                     |
| [p1-handoff.md](p1-handoff.md)                                                               | per-item steps and acceptance checks                                |
| [o4-staging-environment-isolation-decision.md](o4-staging-environment-isolation-decision.md) | the O4 decision to take                                             |
| [o6-cloudflare-rules.md](o6-cloudflare-rules.md)                                             | exact Cloudflare rule parameters                                    |
| [low-compute-working-plan.md](low-compute-working-plan.md)                                   | which commands to run per changed package                           |
| `FINAL-STATUS-REPORT.md`, `P1-CLOSURE-READINESS.md`, `P1-PREPARATION-SUMMARY.md`             | dated snapshots; if they differ from `roadmap.md`, the roadmap wins |

Automated part of the gate: `node infra/cloudflare/scripts/launch-gate.mts` (with the production
deploy variables exported). It fails while legal content is pending, while any production
variable is missing or invalid, or if the admin's CSP allows images from anywhere but itself and
the photo host. `deploy.mts` prints its result before every production deploy, without stopping on it.
