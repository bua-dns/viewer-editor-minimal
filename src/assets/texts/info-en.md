# How to Use This Tool

This app helps you review and edit item data (JSON/CSV), including scan previews and configurable fields.

---

## 1) Choose mode and load data

- The app can run in **Offline** or **Online** mode (if enabled in your setup).
- In **Offline**, choose **JSON** or **CSV**, then upload a matching file.
- With no data loaded, you can use **Use sample data**.
- In **JSON** mode (before loading data), **Start from scratch** can create records from scan URLs.
- With no data at all: add fields in **Configuration**, click **Apply configuration**, then create items in **Edit** with **New item**.

---

## 2) Edit items

- In **Edit**, search across all fields (from three characters).
- Select an item to edit it in the right panel; **Full width** widens the editing panel.
- If a `scan` URL points to an image, you get preview + lightbox.
- Use previous/next to move through the filtered list.
- You can mark items with **Suspend editing** to postpone them.
- Accept a greyed-out suggestion with the check mark or Enter.
- If a **mark-as-edited basis** is set, edited items show a pencil icon.
- If a hierarchy is configured, the list shows **categories** first; a click opens one, and its items are grouped by the second level. **Unassigned** collects items without a category.

---

## 3) Configure and replace values

- In **Configuration**, add/remove/reorder fields and set labels, placeholders, and field types.
- Field types: **normal**, **Text area**, **Number**, **Yes/No**, **Candidate** (a proposal for a target field), **Wikidata autosuggest**, **Wikidata list** (shows stored Wikidata items with a link, not editable).
- Nothing takes effect until you click **Apply configuration**, which updates all loaded items. **Online, it also writes the configuration to the database at once, for everyone** working with this collection.
- In **Replacements**, define text replacements globally or per field. Online, they apply to the entire collection, not only the open category.

---

## 4) Optional: connect to database (Online)

- In the **Settings** tab, set your Strapi connection profile and test it.
- In **Online** mode, log in and load settings/items from Strapi. Categories load when you click them; **Whole collection** searches all categories at once (500 hits at most).
- Local upload/download controls are hidden in Online mode.
- Use **Save changes** to send all edits (and new draft items) to Strapi, or **Save item** for the open item only.
- If someone else changed the same field in the meantime, that item is not written and the message names the field. Check it and save again.
- Logging out, switching to Offline, another category or a search would discard unsaved changes; the app asks first. After logging out the list is empty.
- Where set up, **Derive item** creates a new, linked item in another collection from the selected one.

---

## 5) Save safely

- In Offline mode, use **Download JSON** or **Download CSV**.
- **JSON export** includes data, config, replacements, suspended items, and viewer settings.
- **CSV export** includes data only.
- **Reset** asks first, then restores the last imported state and discards unsaved changes.
- Nothing is saved automatically offline: the browser asks before you close or reload, after that unsaved changes are lost.

---

## 6) Appearance

- In the **Settings** tab, under **Viewer settings**, set the language and primary colour. **Apply to data source** saves them in the JSON file offline, or in the database online.
