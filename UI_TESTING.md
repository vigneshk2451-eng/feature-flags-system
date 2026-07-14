# UI Testing Guide

Step-by-step instructions to manually test all features through the browser.

Make sure the backend server is running before you begin:

```bash
cd backend
DB_USER=root DB_PASSWORD=yourpassword npm start
```

---

## Step 1 — Super Admin: Create an Organization

1. Open **http://localhost:3000/super-admin**
2. Email and password are pre-filled — click **Login**
3. In "Create Organization", type `Acme Corp` → click **Create**
4. Verify the org appears in the table below with an ID and timestamp

---

## Step 2 — Org Admin: Sign Up and Create Flags

1. Open **http://localhost:3000/admin**
2. Click the **Sign Up** tab
3. Select `Acme Corp` from the dropdown
4. Enter any email (e.g. `admin@acme.com`) and password (min 6 chars) → click **Create Account**
5. You'll land on the dashboard — verify it shows `Managing flags for: Acme Corp`
6. In "Add Feature Flag", type `dark_mode` → click **Add Flag**
7. Verify flag appears in the table with status **Disabled**
8. Click **Enable** → verify status changes to **Enabled**
9. Add a second flag `new_checkout`, enable it immediately using the checkbox
10. Click **Disable** on `dark_mode` → verify it turns red/Disabled
11. Click **Delete** on `new_checkout` → confirm the dialog → verify it disappears

---

## Step 3 — End User: Check a Flag

1. Open **http://localhost:3000/user**
2. Select `Acme Corp` from the dropdown
3. Type `dark_mode` → click **Check Feature**
4. Verify a **red** result appears: `"dark_mode" is DISABLED for "Acme Corp"`
5. Go back to `/admin`, enable `dark_mode`
6. Return to `/user`, check `dark_mode` again → now shows **green** ENABLED
7. Type `nonexistent` → verify a **yellow** result: flag does not exist

---

## Step 4 — Verify Session Persistence

1. On `/admin`, refresh the page → verify you stay logged in (token in localStorage)
2. Click **Logout** → verify you're taken back to the login screen
3. Login again with the same credentials → verify dashboard loads

---

## What to Look For

| Check | Expected |
|---|---|
| Org created | Appears in table with ID + date |
| Duplicate org name | Red error message |
| Flag created | Appears with Disabled pill |
| Flag enabled | Green "Enabled" pill |
| Flag deleted | Removed from table |
| User check (enabled) | Green box with ENABLED |
| User check (disabled) | Red box with DISABLED |
| User check (missing) | Yellow box "does not exist" |
| Logout | Returns to login screen |
