# Bible lineage MCP app

Cloudflare Worker that reads the STEP Bible tables in Neon and shows the lineage and family of any person.

- `/mcp` MCP server (tools `search_people`, `show_person`, UI resource `ui://bible-lineage/person.html`)
- `/` the same page as a plain website, `/api/search?q=`, `/api/person?id=` and `/api/graph?id=&up=&down=`
- The Lineage tab is a layered graph, like a dbt lineage view: `up` generations of parents (father and mother) on the left, `down` generations of children on the right. The page fetches other depths through the app-only `lineage_graph` tool (MCP) or `/api/graph` (web).

## Deploy
1. `npm install`
2. `npx wrangler secret put DATABASE_URL` and paste the Neon connection string (Neon console, STEP Bible project, Connect).
3. `npx wrangler deploy`
4. In Claude: Settings > Connectors > Add custom connector, URL `https://bible-study-tool-mcp-app.<your-subdomain>.workers.dev/mcp`.

The endpoint has no login. The data is public Bible data, but anyone with the URL can use your Neon compute.

`npm test` checks the graph logic against a small David-family fixture.

## Notes
If the Worker reports a database error, check that the `DATABASE_URL` secret is set.

## Amharic toggle

The EN / አማ switch in the header changes the interface text and shows Amharic names.

- **UI text**: translated strings live in `src/ui.html` (the `D` table). Descriptions that come from the STEP Bible database (for example "son of Jesse") stay in English.
- **Names**: `src/data/amharic-names.json` maps Strong's numbers to Amharic names, and `src/data/amharic-books.json` holds the Amharic book names. The Worker joins them to the database through the `proper_names` table (`ustrong`), so a name with no Amharic form falls back to English.
- **How the names were made**: for each Strong's number, the 1954 E.C. Amharic text from [debessay/amharic-bible](https://github.com/debessay/amharic-bible) was aligned verse by verse with the Strong's-tagged KJV, and the Amharic word that appears in almost every verse containing that number was picked. Only matches that passed a confidence check are kept (about 1,350 of 2,700). They are machine-extracted, so they can contain mistakes; edit the JSON to correct one.
- **Searching** also works in Amharic, for example `ሰሎሞን`.
- **Licence note**: the shipped data is only short proper names, not Bible text. The underlying 1954/1962 translation is associated with the Bible Society of Ethiopia, so check its terms before commercial use.
