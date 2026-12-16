# Bible lineage MCP app

Cloudflare Worker that reads the STEP Bible tables in Neon and shows the lineage and family of any person.

- `/mcp` MCP server (tools `search_people`, `show_person`, UI resource `ui://bible-lineage/person.html`)
- `/` the same page as a plain website, `/api/search?q=` and `/api/person?id=`

## Deploy
1. `npm install`
2. `npx wrangler secret put DATABASE_URL` and paste the Neon connection string (Neon console, STEP Bible project, Connect).
3. `npx wrangler deploy`
4. In Claude: Settings > Connectors > Add custom connector, URL `https://bible-study-tool-mcp-app.<your-subdomain>.workers.dev/mcp`.

The endpoint has no login. The data is public Bible data, but anyone with the URL can use your Neon compute.

`npm test` checks the graph logic against a small David-family fixture.

## Notes
If the Worker reports a database error, check that the `DATABASE_URL` secret is set.
