# Shared site markup

Run `node tools/build-site.cjs` from the repository root and serve **dist** for local previews.
GitHub Pages runs the same command in GitHub Actions on every push to `main` (see `.github/workflows/pages.yml`) and serves the rendered **dist**. The source HTML files contain build-time includes.
Run `node --test tests/*.cjs` to check the editor, quote handling and page rendering.

- Use `{{include header}}` or `{{include gallery/graphics/branding}}` to include an HTML file from this directory. Nested includes are allowed.
- Use `{{root}}` for paths relative to the site root. The build supplies the correct number of parent directories.
- Change the shared CSS and JavaScript cache version in `tools/render-page.cjs`.
- Edit gallery entries here once for both the overview and detail page. Keep garment-specific prices and sizes in each product page.
