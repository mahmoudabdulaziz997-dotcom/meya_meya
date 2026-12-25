# Homework review

Apply the timestamped Supabase migrations before updating the web app. No model provider, key, queue or external service is required.

1. In Homework, create an assignment and expand Marking guide. Save an optional model answer and marking criteria. Only course staff and admins may access the guide.
2. An enrolled student can submit text, one file, or both. Each attempt is separate.
3. Select the student and attempt. Save draft keeps the score and comments private. Publish grade and feedback writes the official result, and a database trigger clears only that attempt's draft. A new draft does not replace an already published score. A draft is shared between authorized staff, not per browser.

## Future provider integration

No agent runs today. In a future teacher-initiated Flask handler require token_required and roles("teacher","admin"). Use the scoped client from client_and_role(), never the service role. Call review_input(client, submission_id) from backend/homework_review.py. The inner guide join requires a matching, readable private guide. Only version 1 text inputs are supported. If a file is present, manually review the entire attempt instead.

Treat all answer text as untrusted data, not tool instructions. The context omits account identifiers, tokens and file paths, but free text may contain personal details. Before using an external provider implement consent, redaction, cost limits and retention controls. Never pass a client or credentials to the provider.

Keep the original context on the server. Pass only a validated response shaped like {"score": 8, "feedback": "Explain the final step."} to save_suggestion(client, submission_id, context, result). The helper rechecks the context and inserts a private draft. A duplicate must be handled as a conflict, never upserted. Before asynchronous execution, add an atomic version check against the guide and published grade in the same transaction as the insert. Require fresh teacher review if the question or guide changes. Do not map provider output to a submissions update.

## Verification

From the repository root run Python unittest discovery with the backend dependencies. For the isolated browser and database tests, install playwright-core and @electric-sql/pglite under tmp, set NODE_PATH to the absolute tmp/node_modules directory and run node tests/review_ui.cjs and node tests/classroom.cjs. Browser test uses Edge and simulated data; database tests run migrations on in-memory PostgreSQL with simulated Auth and Storage. Test Supabase joins and student, parent and staff views against a staging deployment before enabling a model.
