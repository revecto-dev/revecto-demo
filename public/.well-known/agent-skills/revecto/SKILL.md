---
name: revecto
description: Convert HTML to PDF, or render a saved template with JSON data to PDF, through the Revecto HTTP API.
---

# Revecto

Revecto converts HTML to PDF over HTTP. Use it when a task needs a PDF built from an HTML document, or from a saved template and JSON data.

## Authenticate

Every request needs an API key. A person creates the key at https://app.revecto.dev/keys and gives it to you. Send it on every request:

    Authorization: Bearer rvt_...

## Endpoints

- `POST /v1/convert` converts an HTML document to PDF.
- `POST /v1/render` renders a saved template with JSON data, then converts it to PDF.

Send requests to the host of the project's region: https://api.eu.revecto.dev, https://api.us.revecto.dev or https://api.apac.revecto.dev.

## Reference

- OpenAPI document: https://docs.revecto.dev/openapi.json
- Documentation index: https://docs.revecto.dev/llms.txt
- Full documentation in one file: https://docs.revecto.dev/llms-full.txt
