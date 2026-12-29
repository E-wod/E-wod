# Shared site markup

Run `node tools/build-site.cjs` from the repository root and serve **dist** for local previews.
Netlify uses the same command. Edit templates in tools/pages and run `node tools/build-site.cjs --sync` before committing. This also updates the checked-in routes for static hosting.
Run `node --test tests/*.cjs` to check the editor, quote handling and page rendering.

- Use `{{include header}}` or `{{include gallery/graphics/branding}}` to include an HTML file from this directory. Nested includes are allowed.
- Use `{{root}}` for paths relative to the site root. The build supplies the correct number of parent directories.
- Change the shared CSS and JavaScript cache version in `tools/render-page.cjs`.
- Edit gallery entries here once for both the overview and detail page. Keep garment-specific prices and sizes in each product page.
