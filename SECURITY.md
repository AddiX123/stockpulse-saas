# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 1.0.x | Yes |
| Earlier | No |

## Reporting a vulnerability

Please do not open a public issue for a security report. Use GitHub's private vulnerability reporting or contact the repository maintainer with:

- a description of the issue;
- the affected route, tenant, or component;
- reproduction steps and impact;
- any logs or proof of concept, redacted for secrets.

The project uses organization-scoped database access, signed stock movements, hashed passwords, verified webhooks, and tenant-scoped lookups. Reports that demonstrate a cross-tenant data leak, authentication bypass, or stock-integrity issue are high priority.

We will acknowledge reports and aim to provide a timeline for remediation. Please give upstream a reasonable opportunity to fix the issue before public disclosure.

## Safe harbor

Please avoid testing production data or running destructive tests against a deployed instance. Use a local or dedicated environment, and do not access other organizations' data.
