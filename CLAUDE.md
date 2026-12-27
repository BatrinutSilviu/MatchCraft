# Matchcraft

## Phones: run the mobile-optimizer agent after every big interface change

After a big change that touches what people see (a new page, feature or component, or changes across
several files in `src/`), run the `mobile-optimizer` agent before committing and pushing. Tell it what
changed and which screens are affected, check its edits, and include them in the same commit.

Skip it for server-only changes and small fixes such as wording or one obvious bug in one place.

`npm run audit:mobile` runs the same checks by hand, in about 30 seconds. It uses its own servers and a
throwaway database.
