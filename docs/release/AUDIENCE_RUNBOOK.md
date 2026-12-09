# 体验青助助: audience instance runbook (AUTH-AUDIENCE-MVP)

The audience instance is a **separate** copy of the app. Each visitor in the room scans a QR code and gets their own temporary **fictional** account (student companion, family member, or older adult), in one shared world with the seeded characters.

> **Status: prepared and tested locally only. Nothing is purchased, deployed, pushed or exposed.**
> Deployment needs the owner's authorization after the provider, price and Beijing-connectivity checks in §1.

**Separation from the presenter**
- The presenter laptop, `C:\qzz-classroom`, its database and release `1b98db6` are never touched by anything here.
- The audience instance runs on its own server, with its own directory (`data-audience/`), port (8810) and database.

---

## 0. What the audience can and cannot do

**Visitors can:**
- post, comment, like and follow;
- message each other (and send requests to the characters, who **never reply**);
- browse discovery and companions;
- create requests (older adult and family roles);
- apply and negotiate (students);
- earn independent points, coupons and outfits.
- **Older adult and student, together, can go all the way to a confirmed booking:**
  - request, application, agreement, booking, venue, the older adult's own consent, then mock payment.
- **A family visitor stops before the relative's consent.** That consent is the operator's simulated channel, which the audience instance does not have. The screen shows the real reason.

**Visitors cannot** — enforced by the server, not by hidden buttons:
- use any operator or moderator function (those routes do not exist on this instance);
- act as a seeded character or as anyone else's account;
- choose or type an account id or name;
- reset, move the clock, or simulate consent;
- read any data before joining.

**Visits, settlement and reviews** need the operator's demo clock. They stay in the presenter's demonstration.

---

## 1. Hosting (recommendation, for owner decision)

**Recommended: a small Hong Kong-region cloud server.**
- Mainland regions need an ICP filing before serving a domain on ports 80/443, and that cannot be completed before 12-17.
- Hong Kong servers do not need ICP ([Alibaba Cloud FAQ](https://help.aliyun.com/en/simple-application-server/support/faq)).

**Candidates (prices change: confirm in the console before buying):**

| Option | Size | Indicative price | Note |
|---|---|---|---|
| Alibaba Cloud Simple Application Server, Hong Kong | 2 vCPU / 1–2 GB | CNY 24–34 per month (limited daily stock) | [official FAQ](https://help.aliyun.com/en/simple-application-server/support/faq) |
| Tencent Cloud Lighthouse, Hong Kong | 2 vCPU / 2 GB | about USD 4–8 per month (promotional prices vary) | [product page](https://www.tencentcloud.com/products/lighthouse) |

- **Either is enough for the load tested** (§5): 60 simultaneous visitors with a p95 of a few tens of milliseconds on a single process.
- **Not recommended:**
  - mainland regions (ICP filing);
  - overseas PaaS (Render, Fly, Railway): shared domains are often slow or blocked from the mainland;
  - tunnels from a laptop (excluded by the owner).

**Domain.** You need a domain or subdomain whose A record points to the server, so that Caddy can obtain a Let's Encrypt certificate. A raw IP address gets no trusted certificate.

### Beijing connectivity check

**I could not check this from here. Do it before deciding.**
- From Beijing, on **mobile data (China Mobile, Unicom and Telecom if possible)** and on the **campus Wi-Fi**:
  - open `https://<domain>/api/health`;
  - load the welcome page;
  - join once.
- Most providers offer a trial or hourly billing, so test on a temporary instance before the paid month.
- Write down the load time. Anything over about 3 s for the first page is a warning sign.

---

## 2. Server setup (once, after authorization)

Ubuntu 22.04/24.04, as a normal user with sudo.

1. **Firewall.** Allow inbound 22 (SSH, preferably only from your own IP), 80 and 443. Nothing else. Use the provider's security group as well.

2. **Install Node 24, git, Caddy and qrencode:**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt-get install -y nodejs git qrencode
   ```
   ```bash
   sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl && curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg && curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list && sudo apt-get update && sudo apt-get install -y caddy
   ```

3. **Get the code** (the audience branch, after review) and build:
   ```bash
   git clone --branch claude/funny-mendel-seigo3 https://github.com/apophilsdepute/gongxiang-ernv.git ~/qzz-audience && cd ~/qzz-audience && npm ci && npm run build
   ```
   - The repository is private until the owner decides otherwise.
   - Instead of cloning, you can copy an offline archive with `scp`.

4. **Configuration.** Create `~/qzz-audience/.env.audience` with `chmod 600`. Choose your own random event code.
   ```bash
   printf 'AUDIENCE_ORIGIN=https://<domain>\nAUDIENCE_EVENT_CODE=%s\nAUDIENCE_MAX_ACCOUNTS=300\n' "$(openssl rand -hex 8)" > ~/qzz-audience/.env.audience && chmod 600 ~/qzz-audience/.env.audience
   ```

5. **Caddy** (`/etc/caddy/Caddyfile`). Node listens on 127.0.0.1 only, so Caddy is the only way in.
   ```
   <domain> {
     encode gzip
     reverse_proxy 127.0.0.1:8810
     log {
       output file /var/log/caddy/audience.log { roll_keep 2 }
     }
   }
   ```
   Then run `sudo systemctl reload caddy`.
   - Caddy passes the public `Host` header unchanged. The app accepts exactly the host of `AUDIENCE_ORIGIN`, and checks `Origin` against it.
   - The app never reads `X-Forwarded-For`. There is no per-IP limit, so a whole class behind one campus address can join.

6. **Service** (`/etc/systemd/system/qzz-audience.service`, with your username):
   ```
   [Unit]
   Description=Qingzhuzhu audience instance (fictional data)
   After=network.target
   [Service]
   User=<user>
   WorkingDirectory=/home/<user>/qzz-audience
   ExecStart=/usr/bin/npm run audience:serve
   Restart=on-failure
   [Install]
   WantedBy=multi-user.target
   ```

---

## 3. On the day (12-17)

1. **Build the world on the morning of the presentation.** The fresh requests are dated 1–7 days ahead; the enrichment layer's 24 NPC requests are dated 3–24 days ahead (AUTH-DEMO-POLISH: 38 fictional NPC accounts, posts, comments, likes, conversations; `docs/release/DEMO_POLISH_REPORT.md`).
   ```bash
   cd ~/qzz-audience && npm run audience:build
   ```
   It rebuilds `data-audience/` from scratch and leaves **admission closed**.

2. Start the service:
   ```bash
   sudo systemctl start qzz-audience
   ```

3. Make the QR code. The event code is carried in the URL fragment (`#code=…`), so it is never sent to the server logs.
   ```bash
   source ~/qzz-audience/.env.audience && qrencode -s 12 -o ~/qr.png "$AUDIENCE_ORIGIN/#code=$AUDIENCE_EVENT_CODE"
   ```

4. **Rehearse.** Scan with your own phone; admission is still closed, so you should see 「体验入口暂未开放」.

5. Open admission when you show the QR code:
   ```bash
   cd ~/qzz-audience && npm run audience:admission -- open
   ```
   `npm run audience:admission -- status` shows the number of visitors.

6. Close it when you move on. Visitors who already joined carry on.
   ```bash
   npm run audience:admission -- closed
   ```

**Notes**
- **Refreshing the page keeps a visitor's identity** (server session cookie).
- **If the service restarts,** sessions are lost and visitors simply join again with a new account. Their old accounts stay in the database and count toward the cap (300 by default).
- **The cap is a safety limit, not a tested capacity.** 60 simultaneous visitors were tested (§5).
- **The tutorial is kept in page memory only.** No browser storage is used; a reload skips it.

---

## 4. After the presentation: shutdown and cleanup

```bash
cd ~/qzz-audience && npm run audience:admission -- closed
```
```bash
sudo systemctl stop qzz-audience && sudo systemctl disable qzz-audience
```
```bash
rm -rf ~/qzz-audience/data-audience ~/qzz-audience/.env.audience ~/qr.png && sudo rm -f /var/log/caddy/audience.log*
```
Then **delete the server instance** in the provider console (this also removes its disk), and remove the DNS record.

---

## 5. Verification done locally (this container; not on the VM)

- Unit and integration tests: `tests/unit/audience.test.ts`, `tests/unit/audience-interactions.test.ts`.
- Browser tests: `tests/e2e/audience.spec.ts` (zh/en × 375/1280).
- Load test: `scripts/audience-load.mjs` (60 visitors from one address). Results are in `AUDIENCE_REPORT.md`.

Repeat the load test against the VM before the day, ideally from a Beijing network. Only run it on a database that is rebuilt afterwards, because it creates accounts:
```bash
node scripts/audience-load.mjs --base https://<domain> --code <event code> --visitors 60 --minutes 5
```
Then rebuild with `npm run audience:build`.

- **The load test's `--base` must equal `AUDIENCE_ORIGIN`:** the server checks `Origin`.
- **Expect 429s** on posting and messaging: those are the app's existing per-account limits, and the script posts far faster than people.
