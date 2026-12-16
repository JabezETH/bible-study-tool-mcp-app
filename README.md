# Bible lineage MCP app

Cloudflare Worker that reads the STEP Bible tables in Neon and shows the lineage and family of any person.

- `/mcp` MCP server (tools `search_people`, `show_person`, UI resource `ui://bible-lineage/person.html`; tool `show_parallels`, UI resource `ui://bible-lineage/parallels.html`; tool `show_word_study`, UI resource `ui://bible-lineage/word-study.html`)
- `/` the same page as a plain website, `/api/search?q=`, `/api/person?id=` and `/api/graph?id=&up=&down=`
- The Lineage tab is a layered graph, like a dbt lineage view: `up` generations of parents (father and mother) on the left, `down` generations of children on the right. The page fetches other depths through the app-only `lineage_graph` tool (MCP) or `/api/graph` (web).
- `/word` the word study page, `/api/word?word=love&passage=1 John 4:7-12` (or `strong=G26`, `book=Rom`; `verse=1Jn.4.8&strong=G26` for one verse)
- `/parallels` the gospel parallels page, `/api/parallels?ref=Luke 9:10-17` (optional `&with=John 12:1-8; Mark 14:3-9`)

## Deploy
1. `npm install`
2. `npx wrangler secret put DATABASE_URL` and paste the Neon connection string (Neon console, STEP Bible project, Connect).
3. `npx wrangler deploy`
4. In Claude: Settings > Connectors > Add custom connector, URL `https://bible-study-tool-mcp-app.<your-subdomain>.workers.dev/mcp`.

The endpoint has no login. The data is public Bible data, but anyone with the URL can use your Neon compute.

`npm test` checks the graph logic against a small David-family fixture.

## Gospel parallels

`show_parallels` takes a gospel passage and finds the same story in the other gospels, then compares the accounts.

- **Finding parallels**: `theo_events` lists the verses of each event, so a passage is matched to the event that contains it (verse level). When none spans two gospels, the broad ministry sections in `timeline_events` are used, if each gospel's part is short enough to compare (a rough match). A few slips in the timeline refs are fixed in `TIMELINE_FIXES` in `src/parallels.js`.
- **Comparing**: words come from `bible_words` (the main Greek text, `in_main_text`), with their English gloss. Nouns, verbs, adjectives and adverbs are compared by Strong's number, so each word is marked as in every account, in some, or only in this gospel. Each gospel also gets "only here" and "leaves out" lists, names and places, an overlap table, and verse matching (select a verse number to light up the closest verses in the other columns). Synonyms count as different words (for example ἰχθύς and ὀψάριον, both "fish").
- **No parallel**: when only one gospel has the story, the page says so and lists related passages about the same people (`bd_person_verses`), each with a button to compare.
- The tool's text result summarizes the differences so the model can write the compare and contrast in its reply. The parallels page is English only for now.

## Notes
If the Worker reports a database error, check that the `DATABASE_URL` secret is set.

## Amharic toggle

The EN / አማ switch in the header changes the interface text and shows Amharic names.

- **UI text**: translated strings live in `src/ui.html` (the `D` table). Descriptions that come from the STEP Bible database (for example "son of Jesse") stay in English.
- **Names**: `src/data/amharic-names.json` maps Strong's numbers to Amharic names, and `src/data/amharic-books.json` holds the Amharic book names. The Worker joins them to the database through the `proper_names` table (`ustrong`), so a name with no Amharic form falls back to English.
- **How the names were made**: for each Strong's number, the 1954 E.C. Amharic text from [debessay/amharic-bible](https://github.com/debessay/amharic-bible) was aligned verse by verse with the Strong's-tagged KJV, and the Amharic word that appears in almost every verse containing that number was picked. Only matches that passed a confidence check are kept (about 1,350 of 2,700). They are machine-extracted, so they can contain mistakes; edit the JSON to correct one.
- **Searching** also works in Amharic, for example `ሰሎሞን`.
- **Licence note**: the shipped data is only short proper names, not Bible text. The underlying 1954/1962 translation is associated with the Bible Society of Ethiopia, so check its terms before commercial use.

## Word study

`show_word_study` draws one Hebrew or Greek word as concentric rings: the passage in the center, then the book, every book by the same author, and the whole testament.

- **Finding the word**: a Strong's number wins. Otherwise an English or original word is first matched in the passage's own words (`bible_words`), then in `lexicon` by gloss, lemma or transliteration. With only a passage, the page offers the passage's words to pick from.
- **Counting**: `bible_words` rows in the main text whose `main_strong` has the same base number (H2617A and H2617B count together). Rates are per 10,000 words; book sizes are in `src/data/book-words.js`.
- **Authors**: traditional attribution in `AUTHORS` in `src/wordstudy.js` (Moses for the Torah, Paul's 13 letters, John's gospel, letters and Revelation, and so on). A book whose author wrote nothing else, or whose author is unknown (Job, Esther, Hebrews), has no author ring.
- The page is English only for now.
