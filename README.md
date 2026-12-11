# Dev Snippets

A browser-based command library for developers. Search by task or executable, choose a snippet, fill in its parameters and copy the output. The site generates text for the user to run in the indicated shell, SQL client or project file.

Project profiles store reusable host, path, branch and database settings on the current browser. Bookmarks, the IDs of recently copied snippets and personal shell templates are also saved locally. Form drafts are kept in memory. WP-CLI commands support a server shell or a complete SSH command from a local machine.

## Development

Use Node.js 22 or newer and install the locked dependencies with `npm ci`. Start the site with `npm run dev`. Run `npm test`, `npm run lint` and `npm run build` before publishing. The main branch is connected to the existing Vercel deployment.

## Maintain the library

The modules in `src/catalog` define each snippet’s stable ID, category, searchable title, description, fields, optional usage notes and output builder. The builder receives validated string values. Use the shell or SQL quoting helpers for the appropriate argument type and supply a validation message for unsupported input. Choose a stable ID because bookmarks and deep links use it. Add aliases for incoming links in `src/workspace/legacy.mjs`.

The shared workspace in `src/workspace` renders the library, handles browser storage and builds previews. Personal templates use `{{field_name}}` for each shell argument and can be created, edited and deleted from My snippets.
