# Marahuyo Studio Shopify Theme

This repository contains the exported Shopify theme at its root, plus the store-data and Shopify Files exports used by the live storefront.

## Connect to Shopify

1. Push this repository to GitHub.
2. In Shopify admin, go to **Online Store → Themes → Add theme → Connect from GitHub**, then select this repository and branch.
3. Open **Customize** on the connected theme to edit its available theme settings and blocks. Theme code remains in the repository and syncs through the GitHub connection.

This is a block-first theme built for Shopify's Canvas editor. Keep its existing `blocks/` and `.liquid` template structure; it intentionally does not use `sections/` or JSON templates.

## Store data and media

- `store-data/` contains exported product, collection, page, menu, blog, and metaobject data. Connecting the theme does not import this data into Shopify; use it to recreate or import store content separately.
- `images-and-files/` contains the 168 files from Shopify **Content → Files**. GitHub theme sync does not upload these files to Shopify. Upload them separately with their existing filenames when setting up a different store. The theme's image URLs point to the original Shopify store and may need updating if the destination store is different.

The uploaded media export includes two `.docx` files as well as storefront images. Review those documents before publishing this repository or uploading them to another store.

## Theme source

`config/settings_schema.json` and the schemas in `blocks/` define the merchant-editable controls. `config/settings_data.json` contains the exported theme settings. The original `README.txt`, `AGENTS.md`, and `DESIGN.md` provide additional export and implementation notes.
