# Disposable Plates Store (React + Vite + Supabase)

A mobile-friendly online shop for eco-friendly disposable plates, bowls and cups (areca leaf, sugarcane, paper). Customers browse products, sign up, order with cash on delivery and track their orders. The shopkeeper manages everything from an admin panel.

**Customer side:** product browsing and search, cart, login/signup, forgot password, checkout (login required), live order tracking, cancel a pending order, "Order again", and a downloadable PDF order slip once the shop confirms the order.

**Admin side (`/admin`):** dashboard, orders (search, filters, status updates, WhatsApp message button, printable slip), products (add, edit, remove, photo from camera or device, stock), and shop settings (shop name, banner text, categories, contact details, social links, reviews).

**Behind the scenes:** prices and stock are enforced by the database (customers cannot change prices), stock goes down when an order is placed, and the shopkeeper gets a Telegram alert for each new order.

**Built with:** React 19, Vite, Tailwind CSS 3, React Router, Supabase (database, login, file storage, Edge Functions). Hosting: Vercel.

---

## Contents

1. [Prepare a new computer](#1-prepare-a-new-computer)
2. [Get the code](#2-get-the-code)
3. [Create the Supabase project](#3-create-the-supabase-project)
4. [Connect the website to Supabase (.env)](#4-connect-the-website-to-supabase-env)
5. [Set up the database](#5-set-up-the-database)
6. [Login settings in Supabase](#6-login-settings-in-supabase)
7. [Create the admin account](#7-create-the-admin-account)
8. [Run the website on your computer](#8-run-the-website-on-your-computer)
9. [Telegram order alerts (optional)](#9-telegram-order-alerts-optional)
10. [Put the website online (Vercel)](#10-put-the-website-online-vercel)
11. [Handover checklist for the client](#11-handover-checklist-for-the-client)
12. [Everyday commands](#12-everyday-commands)
13. [Troubleshooting](#13-troubleshooting)
14. [Security rules](#14-security-rules)
15. [Project structure](#15-project-structure)

---

## 1. Prepare a new computer

Install these once (Windows steps; macOS/Linux are the same apart from the installers):

1. **Node.js** (LTS version, 20.19 or newer, or 22.12 or newer): https://nodejs.org
2. **Git:** https://git-scm.com/downloads
3. **VS Code** (optional but recommended): https://code.visualstudio.com

Check they work. Open **Command Prompt** (Windows key, type `cmd`) and run:

```
node -v
npm -v
git --version
```

Each should print a version number. If `node -v` shows a version older than 20.19, install a newer one.

---

## 2. Get the code

Pick a folder, for example `E:\projects`, then:

```
cd /d E:\projects
git clone https://github.com/vermavijay5670-cmd/easy-sell.git easy-sell
cd easy-sell
npm install
```

`npm install` downloads all the packages into a `node_modules` folder. It takes a minute or two.

> If you received the project as a **zip file** instead, extract it, open a Command Prompt inside the extracted folder, and run only `npm install`.

---

## 3. Create the Supabase project

Supabase is the online database and login system. It's free to start.

1. Go to https://supabase.com and sign up.
2. Click **New project**. Choose a name, a **database password** (save it somewhere safe), and the region closest to your customers (for India, **Mumbai** if available, otherwise **Singapore**).
3. Wait a couple of minutes until the project finishes setting up.
4. Copy two values (menu names can differ slightly between Supabase versions):
   - **Project URL.** It looks like `https://abcdxyz.supabase.co`. It is shown under **Project Settings → Data API**, or behind the **Connect** button at the top.
   - **Publishable key.** It starts with `sb_publishable_`. It is under **Project Settings → API Keys**. (Older projects call it the "anon public" key. That works too.)

> Use only the **publishable / anon** key. Never use the key named **secret** or **service_role** anywhere in this website.

---

## 4. Connect the website to Supabase (.env)

In the project folder, copy the example file:

```
copy .env.example .env
```

Open `.env` in VS Code and fill in the two values, with no quotes and no spaces:

```
VITE_SUPABASE_URL=https://abcdxyz.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxxxxxxxxxx
```

- The names must be spelled exactly as shown. A single wrong letter makes the website ignore the value and show "Supabase not configured".
- The `.env` file is private and is already excluded from Git. **Never upload it to GitHub.**
- If the website is already running, stop it and start it again after editing `.env`.

---

## 5. Set up the database

All the database files are in the project folder. For **each file below, in this order**:

1. Open the file in VS Code and copy everything (Ctrl+A, Ctrl+C).
2. In Supabase, open **SQL Editor → New query**.
3. Paste, then click **Run**. You should see "Success".

| # | File | What it does |
|---|------|--------------|
| 1 | `supabase-schema.sql` | Creates the products and orders tables and adds 20 sample plate products (no photos). Orders stay locked until file 2. |
| 2 | `supabase-migration-customer-auth.sql` | Customer accounts, order history, the admin list, access rules |
| 3 | `supabase-migration-order-safety.sql` | Server-side prices, stock reduction, limit of 5 pending orders |
| 4 | `supabase-migration-products.sql` | Admin can delete products, photo storage for product pictures |
| 5 | `supabase-migration-settings.sql` | Shop name, banner, categories, contact details, reviews |
| 6 | `supabase-migration-admin-orders.sql` | Fast dashboard numbers and order list |
| 7 | `supabase-migration-customer-cancel.sql` | Lets customers cancel their own pending orders |
| 8 | `supabase-migration-grants.sql` | **Required on new Supabase projects.** Lets the website reach the tables (see the note below) |
| 9 | `supabase-migration-hardening.sql` | Abuse limits (per phone / per hour), field size limits, throttled order tracking, hides inactive products |
| 10 | `supabase-migration-variants.sql` | Product options (single piece, bundle of 50 ...) with their own price and a "bundle of" number; all options draw from the product's one stock. Run after file 9 |
| 11 | `supabase-migration-delivery.sql` | Delivery agents: login, profile with Aadhaar details, assigned orders and delivery record (see "Delivery agents" below). Run after file 10; run it again after updating the project, it upgrades itself |
| 12 | `supabase-migration-telegram.sql` | Telegram alerts. **Do this one later, in step 9 below.** |
| 13 | `supabase-migration-mrp.sql` | Original price ("MRP") for products: shows ₹1,994 ~~₹4,999~~ 60% off. Run after file 10; changes no existing data |
| 14 | `supabase-migration-reopen.sql` | The admin can always change a cancelled order (re-opening no longer fails when the stock was sold meanwhile or the product was deleted). Run after file 10; changes no data |

Notes:
- **Do not skip file 8.** Newer Supabase projects do not give tables created in the SQL Editor to the website automatically. Without it, every request fails with "permission denied": admin login says "does not have admin access" and orders say "Could not place your order", even though the data looks correct in Supabase.
- Every file is safe to run again. Running one twice never deletes data. Once file 10 has been run, files 3 and 9 no longer replace the order and stock functions, so running them again can never switch off option pricing.
- If a file says something "already exists", that's fine.
- Run them in the order shown. File 9 stops with a clear message if files 2 or 3 haven't been run.
- After you update the project in the future, re-run the files that changed (see [Updating the website later](#updating-the-website-later)).

**Check that it worked.** After file 9, run this in the SQL Editor. Every column must say `true`:

```sql
select
  has_table_privilege('authenticated', 'public.orders', 'INSERT')  as orders_insert,
  has_table_privilege('authenticated', 'public.admins', 'SELECT')  as admins_read,
  has_table_privilege('anon', 'public.products', 'SELECT')         as products_read,
  to_regprocedure('public.is_admin()') is not null                 as is_admin_function,
  to_regclass('public.track_attempts') is not null                 as hardening_applied;
```

If `orders_insert`, `admins_read` or `products_read` is `false`, run file 8 again. If `is_admin_function` is `false`, run file 2. If `hardening_applied` is `false`, run file 9.

The 13 sample products are everyday groceries (vegetables, fruits, milk, bread, rice, dry fruits) and paper plates, without photos (a placeholder shows until you upload one). Replace them with your real products and photos from the admin panel. You can also change the shop name, banner text and categories any time in Admin → Shop Settings.

**Already running a shop?** Do not start over and do not re-run `supabase-schema.sql`. Run only the migration files from the table above that you have not run yet, in order. Your products, orders and settings are kept.

---

## 6. Login settings in Supabase

In Supabase go to **Authentication**:

1. **Sign In / Providers → Email:** make sure Email is turned on.
   - **Confirm email (turn this ON):** with it ON, a new customer gets an e-mail with a link and cannot log in until they click it. With it OFF, anyone can sign up with any e-mail address and is logged in at once, which is how fake accounts and junk orders get in. In this website the signup page then shows a "Check your email" screen with a resend button. **Supabase's built-in e-mail sender only delivers to your own team members and allows only a few e-mails per hour, so for real customers you must also set up your own e-mail service (next step).**
2. **URL Configuration:**
   - **Site URL:** `http://localhost:5173` for now (change it to your real website address in step 10).
   - **Redirect URLs:** add `http://localhost:5173/**`

The password-reset link emailed to customers only works for addresses listed here.

---

## 7. Create the admin account

The admin panel is only for people listed in the `admins` table. Customers can never open it.

1. In Supabase: **Authentication → Users → Add user → Create new user**.
2. Enter the admin's email and a strong password. Tick **Auto Confirm User**. Click **Create user**.
3. Go to **SQL Editor → New query**, paste this with the same email, and click **Run**:

```sql
INSERT INTO admins (user_id)
SELECT id FROM auth.users WHERE email = 'admin@example.com';
```

It should say "1 row affected". If it says 0, the email doesn't match the user you created.

To add another admin later, repeat the two steps with their email.

---

## 8. Run the website on your computer

```
npm run dev
```

Open http://localhost:5173 in your browser.

**First-time check (about 10 minutes):**

1. Open http://localhost:5173/admin and log in with the admin account. You should reach the dashboard.
2. **Shop Settings:** set the shop name, the banner text, the categories, and your phone, address and email. These are empty until you fill them in, and empty details are hidden on the site.
3. **Manage Products:** replace the sample products with real ones. Use **Add Product**, and **Take Photo** or **Upload from Device** for the picture. Products still using a sample photo show an orange "stock photo" tag.
4. Open the shop in a private window, sign up as a customer, add products to the cart and place a test order. If this says "Could not place your order", run the check query from step 5 and press F12 → Console for the exact error.
5. In admin **Orders**, open the test order and change its status. The customer's My Orders page updates.

---

## 9. Telegram order alerts (optional)

The shopkeeper gets a Telegram message for every new order and for customer cancellations. The bot token is stored safely inside Supabase and is never in the website code.

**A. Create the bot**
1. In Telegram, open **@BotFather** and send `/newbot`. Follow the steps. It gives you a **token** like `123456789:AAH...`.
2. Open your new bot and press **Start** (or send it any message).
3. Find your chat ID. Open this address in a browser with your token filled in:
   `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates`
   Look for `"chat":{"id":` and note the number after it (a group's ID starts with a minus sign).

**B. Deploy the function**
1. In Supabase: **Edge Functions → Deploy a new function → Via Editor**. Name it exactly `notify-order`.
2. Delete the sample code in `index.ts`, paste in the contents of `supabase/functions/notify-order/index.ts` from this project, and click **Deploy**.
3. Open the function's **Details** and turn **off** "Enforce JWT Verification". (The database calls it using a secret header instead.)

**C. Add the secrets**
In **Edge Functions → Secrets**, add three:

| Name | Value |
|------|-------|
| `TELEGRAM_BOT_TOKEN` | the full token from BotFather |
| `TELEGRAM_CHAT_ID` | your chat ID number |
| `WEBHOOK_SECRET` | any long random text you make up (letters and numbers only) |

To make a random secret on Windows, open PowerShell and run:
`[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")`

Supabase hides secret values after saving, so keep a copy in your notes.

**D. Connect the database**
1. Open `supabase-migration-telegram.sql` and replace the two placeholders **once each** (they appear in the INSERT near the top):
   - `YOUR_PROJECT_REF` becomes the part before `.supabase.co` in your Project URL.
   - `YOUR_WEBHOOK_SECRET` becomes the **same** value you used for `WEBHOOK_SECRET`.
2. Run the file in the SQL Editor.

**E. Test it**
Place a test order. A Telegram message should arrive within seconds. If not, open **Edge Functions → notify-order → Logs**:
- `401` means the secret in the SQL doesn't match the `WEBHOOK_SECRET` secret.
- `404` from Telegram means the bot token is wrong.
- `400 chat not found` means the chat ID is wrong, or you haven't pressed Start on the bot.

---

## 10. Put the website online (Vercel)

1. **Put the code on GitHub.** Create a GitHub account and a new repository, then in the project folder:
   ```
   git add -A
   git status
   ```
   Check that the list does **not** include `.env` or `node_modules`. Then:
   ```
   git commit -m "first version"
   git push
   ```
2. Go to https://vercel.com, sign in with GitHub, click **Add New → Project**, and import the repository. Vercel detects Vite automatically.
3. Before deploying, open **Environment Variables** and add these two. Choose type **Config** (not Secret), because the values are public by design:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

   Leave **Production** ticked, and tick **Preview** too if you want. Vercel shows a warning about the `VITE_` prefix. That's expected and safe for these two values.
4. Click **Deploy**. You get an address like `https://your-shop.vercel.app`.
5. **Update Supabase** (Authentication → URL Configuration):
   - **Site URL:** your real address, e.g. `https://your-shop.vercel.app`
   - **Redirect URLs:** add `https://your-shop.vercel.app/**`
6. If you changed or added environment variables after the first deploy, go to **Deployments → ⋯ → Redeploy**. Variables only take effect on a new deployment.

The included `vercel.json` makes direct links like `/admin` and `/my-orders` work after a page refresh.

---

## 11. Handover checklist for the client

- [ ] Create the **client's own admin login** (step 7) and test it in a private window. Remove your own admin access when you're done supporting the shop:
  ```sql
  DELETE FROM admins WHERE user_id = (SELECT id FROM auth.users WHERE email = 'your-email@example.com');
  ```
  (Only after you've confirmed the client's login works. If no admin remains, nobody can open the panel.)
- [ ] Shop Settings filled in: name, banner, categories, phone, address, email, social links.
- [ ] Sample products replaced with real products and the client's own photos.
- [ ] Real customer reviews added (or left empty, which hides the section).
- [ ] Telegram alerts tested with a real order.
- [ ] A full test order placed, confirmed, cancelled and delivered.
- [ ] Supabase on a **paid plan** (free projects pause after about a week without activity).
- [ ] Client knows: status updates, WhatsApp message button, Print Slip, and how to change stock.
- [ ] Ask the client about: delivery charges and areas, their FSSAI licence number, and Terms / Privacy / Refund pages. These aren't built yet.

### Updating the website later

```
git pull
npm install
npm test
```

Then re-run in the Supabase SQL Editor any `supabase-migration-*.sql` file that changed (they're all safe to re-run), paste the updated `supabase/functions/notify-order/index.ts` into the Edge Function and redeploy it if that file changed, and push to GitHub. Vercel redeploys automatically.

---

## 12. Everyday commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Starts the website on your computer at http://localhost:5173 |
| `npm run build` | Builds the production version (checks for errors) |
| `npm run preview` | Previews the production build |
| `npm test` | Runs the automatic tests (cart, settings, products) |
| `npm run lint` | Checks the code for common mistakes |

An extra database-level test for developers is described in `tests/README.md`.

---

**Original price and "% off".** In Admin → Manage Products, the Add / Edit form has an optional **Original price (₹)** next to the selling price. When it is higher than the selling price, customers see the selling price, the original price crossed out and the discount worked out for them in green (for example ₹1,994 ~~₹4,999~~ 60% off) on the product list and the product page; a live preview in the form shows exactly that. A product with options has an optional original price on each option (the list shows the cheapest option's). Leave it empty for no discount display. It is for display only: orders are always charged the selling price. Run `supabase-migration-mrp.sql` once before using it (until then products still save normally, just without an original price).

**Choose the landmark on a map.** The Landmark box (checkout and Account) has a **Choose on map** button. The customer searches a place, uses their current location, or taps the map / drags the pin to their door; the place name is filled in ("Near Gandhi Chowk, Kankarbagh") and the exact pin is saved with the landmark. The admin sees an **Open pinned location** link on the order, and the delivery agent's **Directions** button goes straight to the pin. The map is OpenStreetMap through the free Leaflet library: no account or key is needed, and it loads only when the picker is opened. OpenStreetMap asks for light use only; if the shop becomes very busy, change the tile address in `src/components/LeafletMap.jsx` and the lookups in `src/lib/geocode.js` to a paid map service. No SQL change is needed.

**Changing a cancelled order.** The admin can change any order, including one the customer cancelled; the status drop-down in Manage Orders always works. Cancelling gives the stock back and re-opening takes it again. Run `supabase-migration-reopen.sql` once so that re-opening is never refused for lack of stock.

**Terms & Conditions page.** The website has a Terms & Conditions page at `/terms`. It is linked from the footer, below the checkout button and on the sign-up form, and it is listed in the sitemap. It uses the shop name and the contact details from Admin → Shop Settings. Its text is in `src/pages/Terms.jsx` (change the wording and the `LAST_UPDATED` date there, then redeploy). The page is a general plain-English template. It describes how the shop works today: Cash on Delivery only, free delivery, cancel online until the order is confirmed, replace or refund a problem item reported on the same day, and a 2-working-day reply to complaints. Check that every promise matches how you really work, and have a lawyer read it before you rely on it.

**Product options (single piece, bundle of 50, bundle of 100...).** In Admin → Manage Products, the Add / Edit form has an **Options** section. Each option has a name, its own price and a **Bundle of** number. The product keeps ONE stock, counted in single units, and every option draws from it: ordering one of an option takes its "bundle of" from the total (with 500 in stock, one order of a bundle of 50 leaves 450; leave "Bundle of" empty for a single unit). The product's Price box fills in by itself with the lowest option price, and the shop shows "From" that price. On the product page the customer picks one option (an option is greyed out when the stock left cannot cover one bundle of it), the price follows the choice, and the cart, checkout, order history, admin orders and printed slip all show the chosen option. The cart treats each option as its own line and makes sure all lines of a product together never use more than the stock. The database takes the price from the option and reduces the stock, and a cancelled order gives the units back. Leave Options empty for a normal single-price product. On a project that is already running, run `supabase-migration-variants.sql` once in the SQL Editor (after the hardening file) before saving a product with options; until then saving shows an error that names this file. If you ran an earlier version of that file, run it again: it converts the old options.

**Delivery agents.** In Admin → **Delivery Agents** the owner adds an agent by choosing a User ID and a password (the Wand button makes a readable random one) and then hands both to the delivery person: a card with Copy and Send-on-WhatsApp buttons appears right after creating. The agent opens **Delivery Login** (link at the very bottom of the website, or `/delivery`), signs in, fills in his profile once (name, mobile number, address, vehicle number, **Aadhaar number and photos of the front and back of the Aadhaar card**, with a tick-box to allow the shop to keep them) and then sees only the orders assigned to him: customer, address, cash to collect, Call and Directions buttons, **Start delivery** and **Mark as delivered**. The owner assigns work on the same admin page: tick the confirmed orders under "Orders ready for delivery", choose an agent and press **Assign** (or **Take back**). Each agent card shows his details, how many deliveries he has done in total, how many orders he has to deliver now, his last login and his assigned orders. The Aadhaar number is checked on the phone while typing (12 digits plus the check digit, so a mistyped digit is caught) and the photos are shrunk on the phone before they are sent. **The full Aadhaar number is never sent to or stored by the shop's server: only its last 4 digits are.** The two photos are not kept in the database either: they go to a **private storage bucket** (`delivery-kyc`, JPEG only, 1 MB each, no public links). The agent card shows only `XXXX XXXX 1234` and "photos on file"; the two photos open only when the admin presses **View Aadhaar**, through links that stop working after about a minute, and **Erase Aadhaar details** deletes the photos and the record for good (for example when an agent leaves; he is asked again if switched back on). The agent himself never gets the photos back; he can only add them, using a one-time ticket that lasts 15 minutes. Reset password logs him out everywhere; Switch off blocks his login but keeps his record; an agent with orders on record cannot be deleted. Only orders that are **confirmed** or **out for delivery** can be assigned. The count of deliveries comes from the orders themselves, so it always matches the Orders page. Agents are not Supabase users and have no access to any table: they only reach the database through functions that check a private session token, passwords are stored hashed, and 8 wrong passwords lock that User ID for 15 minutes (resetting the password lifts it). Run `supabase-migration-delivery.sql` once (after file 10) before using the page; until then it shows a message that names this file. **If delivery agents already exist with Aadhaar details saved, running the updated file keeps only the last 4 digits of each saved number and erases the full numbers for good** (nothing else is lost). Their photos stay in the database until you open the agent in Admin → Delivery Agents → **View Aadhaar** and press **Move photos to private storage**, or erase them.

**Logo and opening screen.** The shop opens straight to the home page: there is no opening animation. The FreshSell logo files are in `public/`: `logo.png` is the full logo (cart, name and tagline) kept for later use, `icons/` holds the app icons (the cart picture on white), `favicon.png` is the browser-tab icon and `og-image.png` is the picture shown when the shop is shared. To use a new logo, replace those files and keep the file names (see "App name and icon" below).


**Product photos, video link and Hindi names.** In Admin → Manage Products, each product can have up to 4 photos (the first one is the main photo on the shop cards), an optional video or photo link (YouTube, Vimeo, a direct .mp4 or an image link, shown on the product page), and an optional Hindi name and description. On a project that is already running, run `supabase-migration-product-media.sql` once in the SQL Editor first (new projects get the columns automatically). Until you run it, saving a product shows an error that names this file.

**Hindi version of the website.** The EN / हिं switch in the header changes the whole customer side of the shop to Hindi and remembers the choice on that phone or computer. All fixed texts (buttons, menus, forms, messages, order statuses, categories, banner and home page texts that you have not changed) are translated from `src/i18n/hi.js`: edit a Hindi sentence there, keeping any `{placeholders}` as they are. Product names and descriptions show in Hindi when you filled in the Hindi fields of the product, otherwise they stay as you typed them. Texts that you typed yourself in Shop Settings (for example a changed banner or heading), reviews, and units such as "Per Sheet" are shown as written. The admin screens stay in English. A new English text added to the code is shown in English in Hindi mode until you add it to `hi.js` (the tests list any that are missing).

## Search engines and link previews (SEO)

What is already set up, with nothing to configure:
- Every page has its own title and description, a canonical link and link-preview tags. Cart, checkout, login, account, favourites, categories, my orders, track order, admin and the "page not found" page are marked `noindex`, so they never show up in Google. On Vercel the same pages are also sent with an `X-Robots-Tag: noindex` header (see `vercel.json`); when you add a new private page, add it to that list too.
- A category page (`/products?category=...`) has its own title, heading and canonical link. An address with a category the shop does not have counts as the full product list.
- A product without a description gets one made from its name and price, so products never share the same description. A written description is still better (step 5 below).
- The home page carries structured data about the shop (name, phone, e-mail, address, social links) and every product page carries product data (name, photo, price in INR, in stock or out of stock) that Google can show as rich results.
- `/sitemap.xml` is created on the fly from your products and categories, and `/robots.txt` points search engines to the sitemap. Both only work on Vercel (they live in the `api/` folder) and need the two `VITE_SUPABASE_` variables set in the Vercel project, which you already have.
- Do not add a `public/robots.txt` file: Vercel would serve that file instead of the `api/robots.js` route, and the sitemap line would disappear. Private pages are deliberately not listed in robots.txt, because a page that is blocked there cannot show its `noindex` to Google.
- When someone shares a product link on WhatsApp, Facebook, Telegram or X, the preview shows that product's own name, photo and price, because those apps are sent to `api/product-meta.js`.

Steps for you:
1. After the site is live, open [Google Search Console](https://search.google.com/search-console), add your website, and under *Sitemaps* submit `sitemap.xml`. Do the same in Bing Webmaster Tools if you like.
2. Recommended: in Vercel → Settings → Environment Variables add `VITE_SITE_URL` with your main address (for example `https://www.yourshop.in`, without a `/` at the end) and redeploy. Canonical links, link previews, structured data, robots.txt and the sitemap then all use this one address, so a second domain or the `*.vercel.app` address is not indexed as a copy of your shop. If you skip it, each page uses the address it was opened on.
3. Replace `public/og-image.png` (1200 × 630 pixels) with your own picture. It is the preview shown when the home page is shared.
4. If you rename the shop, also change the name in `index.html` (title, `og:title`, `og:site_name`) and in `vite.config.js` (`manifest`). The shop name inside the pages follows Admin → Shop Settings by itself.
5. Write a real description for each product in Admin → Manage Products. It becomes the text Google shows under the title.

**Customer app screens (bottom bar).** On phones and tablets the shop has a bottom bar with five tabs: **Home** (the products, which also has the search box), **Categories**, **Favourites**, **Cart** and **Settings**. The current tab is the raised round button. The cart is therefore not in the top header on phones and tablets; on computers the top menu keeps its Cart button and there is no bottom bar. The installed app opens straight on the products; the website in a browser still opens on the landing page.
- **Categories:** all categories in a list on the left and the products of the chosen category on the right.
- **Cart:** the Cart tab opens the full cart: every item with its photo, unit, price and quantity buttons, a trash button to remove it, and, always visible above the bottom bar, the total with **Proceed to Checkout**. On computers the same screen shows the summary beside the items, and the header Cart button still opens the slide-in cart.
- **Favourites:** the heart on every product card and product page saves it to this list. It is kept on that phone or computer (no login needed), so it is not shared between devices.
- **Settings** opens a popup with the profile (or Login and Sign Up buttons), My Orders, My Favourites, Track Order, Delivery Addresses, Payment Methods (Cash on Delivery), Help & Support and About Us. **Help & Support** lists only the contact details you filled in under Admin → Shop Settings (e-mail, phone, WhatsApp, Instagram, Facebook), and **About Us** shows the shop name, tagline and address from the same place. **Delivery Addresses** opens the account screen where the customer saves name, phone, address, city, state, pincode and landmark. The login email is filled in automatically and cannot be edited. The details are kept in the customer's own login profile (no extra database table or SQL needed) and are filled in again at checkout, with the city and state shown together in the City box.
To add or rename a tab, edit the `CUSTOMER_TABS` list at the top of `src/components/CustomerTabBar.jsx`. Phones that installed the app earlier keep opening the old start page until the app is reinstalled, but the app also redirects to the products by itself.

**Colours and logo.** The colours come from the FreshSell logo and are set once in `tailwind.config.js`: `amber` is the logo orange (buttons, prices, highlights) and `slate` is a grey with a hint of the logo's deep green (headers, footer, bottom bar, text). Change those two lists to re-colour the whole shop and admin at once. The logo is shown through `src/components/BrandMark.jsx`, which uses `public/icons/icon-192.png`, so replacing that file changes the logo in the headers, footer, login screens and admin. The grey "no image" picture shown for products without a photo says FRESHSELL and is defined in `ProductCard.jsx` and `ProductGallery.jsx`.

**App name and icon.** The name under the app icon is `short_name` (and `name`) in the `manifest` block of `vite.config.js`; the browser-tab title and link-preview texts are at the top of `index.html`. The icons are in `public/icons/` (192, 512 and a 512 "maskable" one, plus `apple-touch-icon.png`), the browser-tab icon is `public/favicon.png` and the picture shown when the home page is shared is `public/og-image.png`. Replace the files and keep the same names. The shop name shown inside the pages (header, footer, e-mails) is separate: change it in Admin → Shop Settings. A phone that already installed the app keeps the old name and icon until the app is removed and installed again.
The admin login is not linked anywhere in the shop. Open it by typing `/admin` after your website address (for example `https://your-shop.vercel.app/admin`) and bookmark it.

**Admin menu.** After logging in at `/admin`, the admin area has four sections: Dashboard, Manage Orders, Manage Products and Shop Settings. On a computer they are in a dark sidebar on the left (the green button at its top collapses it to icons only, and it remembers your choice). On phones and tablets the same sections are a tab bar at the bottom with a raised round button on the current section. To add or rename a section, edit the `ADMIN_NAV` list at the top of `src/components/AdminLayout.jsx` and add the page route in `src/App.jsx`.

**Verification e-mails for new customers (set up once).** In your Supabase project:
1. *Authentication → Sign In / Providers → Email*: switch **Confirm email** ON and save.
2. *Authentication → Emails → SMTP Settings*: switch **Enable custom SMTP** ON and fill in the details of an e-mail service. Free options that work without owning a domain or with one: Brevo (about 300 e-mails a day, verify your sender address), Gmail (turn on 2-step verification, create an *App password*, host `smtp.gmail.com`, port `465`), or Resend (needs a domain). Use your shop's e-mail as the sender and save.
3. *Authentication → URL Configuration*: set **Site URL** to your live website address and add `https://your-website-address/**` under **Redirect URLs**. The link in the e-mail brings the customer back to the login page of your website.
4. Optional: *Authentication → Emails → Templates → Confirm signup* lets you write the e-mail in your shop's words (the Hindi version is not automatic).
5. Test it: sign up in a private window with a fresh e-mail address. You should get the e-mail within a minute (check spam the first time), and logging in before clicking the link shows the "Check your email" screen again.

Accounts created while Confirm email was OFF stay valid. To remove junk accounts, open *Authentication → Users*.

**Category pictures.** In Admin → Shop Settings → Product Categories, each category has a small square at the start of its row: tap it and choose a photo from the phone or computer (any size; it is shrunk and shown square, so a picture with the subject in the middle works best). The picture is previewed at once and is uploaded when you press **Save Changes**; the **x** on the square removes it. A category without a picture shows its emoji icon, as before. Pictures use the same public photo storage as the product photos (the one set up by `supabase-migration-products.sql`), in a `categories/` folder, and a picture that is replaced or removed is deleted from the storage after saving. No new SQL file is needed.

**How the home page is laid out.** Under the banner come sideways-scrolling rows (swipe on a phone, round arrow buttons on a computer): **Shop by Category** (a square tile with the category's picture, or its icon on a soft colour when it has no picture, and a last "See all" tile), **Popular Products** (the first 12 products), and then **one row for each category that has products**, with a **See all** link that opens that category. A category with no products gets no row. The heading and the line under it for the first two rows are the "Category section" and "Featured" texts in Admin → Shop Settings → Home Page Text; the category rows use the category's own name, icon and order from Product Categories. Below the rows come the "Why choose us" cards and, if you added any, the customer reviews.

**Editing the home page text.** In Admin → Shop Settings there is a **Home Page Text** box: button labels, section headings, the three "Why choose us" cards and the reviews heading. Leave a box empty to use the standard text. On a project that is already running, run `supabase-migration-home-content.sql` once in the SQL Editor first (new projects get the column automatically). Until you run it the website keeps working with the standard texts, but saving home page text will show an error.

## Use it as a phone app (installable)

The website is an installable app (PWA). Nothing extra to set up: deploy as usual and it works over HTTPS (Vercel does this).

- **Android (Chrome):** open the site, tap **Install** on the banner (or the browser menu → *Install app*). It gets a home-screen icon and opens full screen.
- **iPhone (Safari only):** tap **Share → Add to Home Screen**. The banner shows these steps.
- **Updates:** when you deploy a new version, installed apps update themselves the next time they are opened. Nothing to reinstall.
- **Offline:** the app opens without internet and shows a "You are offline" bar. Products, prices, login and orders still need internet, because they always come live from the database.
- **Icon and colours:** the icons are in `public/icons/` and the name/colours are in `vite.config.js` (`manifest`). Replace the PNGs (192, 512 and a 512 "maskable" one) with your logo and keep the file names. Also update the name in `index.html`.
- **Play Store (optional):** to publish the same app on Google Play, upload your live website address to [pwabuilder.com](https://www.pwabuilder.com), choose *Android*, and it produces the package. A Google Play developer account is needed.

To check that it works: open the deployed site in Chrome on Android; the install banner should appear within a few seconds. On a computer, Chrome DevTools → Application → *Manifest* shows any problems.

## 13. Troubleshooting

| Problem | Fix |
|---------|-----|
| "Supabase not configured yet" when signing up or logging in | The URL or key is missing. Check `.env` (names spelled exactly, no quotes) and restart `npm run dev`. On Vercel, add the two variables and **Redeploy**. |
| `'vitest' is not recognized` | Run `npm install` in the project folder. |
| `npm install` or `npm run dev` errors about Node | Install Node 20.19+ or 22.12+ and try again. |
| Admin login says "does not have admin access" | Two possible causes. (1) The account isn't in the `admins` table: do step 7 (the INSERT) with the exact email. (2) The `admins` row is there but the website can't read it: run `supabase-migration-grants.sql` (step 5, file 8). |
| "Could not place your order" with no other message | Usually missing table permissions: run `supabase-migration-grants.sql`, then run the check query in step 5. If it still fails, press F12 → Console and read the `Order save failed:` line. |
| "Shop is not set up yet" on the live site | The two `VITE_` variables are missing on Vercel. Add them and **Redeploy** (step 10). |
| Page shows 404 after refreshing on Vercel | Make sure `vercel.json` is in the project root and redeploy. |
| Customer signup works but no email arrives, or "email rate limit" | Turn off **Confirm email** (step 6) or connect your own email service in Supabase. |
| Password-reset link doesn't work | Add the site address to **Redirect URLs** (step 6 / step 10). |
| Photo upload fails | Run `supabase-migration-products.sql` (it creates the storage bucket). You must be logged in as admin. |
| Shop Settings page says "Couldn't load the current settings" | Run `supabase-migration-settings.sql`, then refresh. |
| Dashboard numbers stop at 1000 orders | Run `supabase-migration-admin-orders.sql`. |
| "Not enough stock" or a product disappears from the cart | Expected. The cart syncs with live stock and prices. |
| "You already have 5 orders waiting" / "This phone number already has 5 orders waiting" | At most 5 pending orders per customer and per phone number. They can cancel one or wait for confirmation. |
| "You have placed many orders in the last hour" | Limit of 10 orders per customer per hour. They can try again later or call the shop. |
| Order tracking says "Too many attempts" | 15 look-ups per phone number per 10 minutes. Wait a few minutes. |
| No Telegram message | See step 9E for what each log error means. |
| Changes to `.env` don't apply | Stop `npm run dev` (Ctrl+C) and start it again. On Vercel, redeploy. |

---

## 14. Security rules

- **Never** commit `.env` or share it. It is in `.gitignore`.
- Only use the **publishable (anon)** key in the website. Never put a `secret` or `service_role` key in any `VITE_` variable, because those values are visible to everyone who opens the site.
- The Telegram token and webhook secret live only in Supabase Edge Function secrets.
- Prices, totals and stock are decided by the database, not the browser.
- Order limits (per customer, per phone number, per hour) and field size limits are enforced by the database (file 9). Turn on **Confirm email** (step 6) before going public.
- The `app_secrets` table (Telegram webhook secret) is deliberately not granted to the website. Don't add grants for it.
- Only users listed in the `admins` table can use the admin panel.
- Delivery agents never get table access. The tables `delivery_agents`, `delivery_sessions`, `delivery_login_attempts` and `delivery_agent_kyc` are deliberately not granted to the website; agents and the admin only use the `delivery_*` / `admin_*_delivery_*` functions from file 11. Don't add grants for these tables. `delivery_agent_kyc` holds only the last 4 Aadhaar digits and the file names of the photos; the photos themselves live in the private `delivery-kyc` bucket. Only the admin can read either (the record through `admin_get_delivery_kyc`, the photos through short-lived links). Never make that bucket public. Aadhaar data is personal data, so collect it only if you need it, keep it only as long as the agent works for you, and erase it when he leaves.
- Use a strong password for the admin account. Anyone with it can see all customer details.

---

## 15. Project structure

```
src/
  pages/            Customer pages (Home, Products, Cart, Checkout, My Orders, ...)
  pages/Admin/      Admin pages (Dashboard, Orders, Products, Delivery Agents, Settings, Login)
  pages/Delivery/   Delivery agent pages (login, profile + assigned orders)
  components/       Navbar, Footer, product cards, cart sidebar, ...
  context/          Shared state: cart, products, settings, customer and admin login
  lib/              Supabase connection, image resizing
  __tests__/        Automatic tests
supabase/functions/notify-order/   Telegram alert function
supabase-schema.sql                First database file
supabase-migration-*.sql           Database updates, run in the order in step 5 (grants and hardening are part of the set)
tests/                             Optional database-level tests
vercel.json, public/_redirects     Make direct links work on hosting
```
