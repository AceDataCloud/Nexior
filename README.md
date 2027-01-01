<div align="center">

# Nexior

### The open-source, self-hostable **all-in-one AI app**

**Every model in one app — ChatGPT · Claude · Gemini · Grok · DeepSeek · Kimi · Midjourney · Flux · Suno · Veo · Kling · Wan — deploy your own in minutes. One AceData key. MIT licensed.**

一个开源、可自托管的**全能 AI 应用** —— 聊天 / 图片 / 音乐 / 视频 的所有模型,一处搞定。几分钟部署你自己的,一个 AceData key 即可使用,MIT 协议。

<p>
  <a href="https://studio.acedata.cloud?utm_source=github">🚀 Live Demo</a> ·
  <a href="#-quick-start">⚡ Deploy in minutes</a> ·
  <a href="https://platform.acedata.cloud/?inviter_id=4c37bac7-d460-4d5e-8a72-8d5312050f2c&utm_source=github&utm_campaign=nexior">🔑 Get an API key</a> ·
  <a href="https://discord.gg/f9GRuKCmRc">💬 Discord</a> ·
  <a href="#-star-us">⭐ Star us</a>
</p>

<p>
  <img alt="stars" src="https://img.shields.io/github/stars/AceDataCloud/Nexior?style=flat&color=blueviolet" />
  <img alt="license" src="https://img.shields.io/badge/license-MIT-blue.svg?style=flat" />
  <img alt="vue" src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat&logo=vuedotjs&logoColor=white" />
  <img alt="capacitor" src="https://img.shields.io/badge/iOS%20%2B%20Android-Capacitor-119EFF?style=flat&logo=capacitor&logoColor=white" />
  <img alt="deploy" src="https://img.shields.io/badge/deploy-Vercel%20%7C%20Docker-black?style=flat&logo=vercel" />
</p>

</div>

## WeChat login origins

Web visits retain `YYYYMMDD.studio.acedata.cloud` isolation. Date aliases resolve
the canonical Site identity, while login callbacks stay on the initiating
origin and preserve path, query and fragment. Reopening on the same day reuses
that origin's saved login. Different date origins keep separate browser storage
and use the existing Auth login flow when the user signs in.

Android, iOS, Windows and macOS use AuthFrontend for sign-in and every
verification step. The app accepts only the completed session or a one-time
SSO callback. Where the native Apple sheet is available, it returns the Apple
credential to the requesting Auth frame through a single-use message port.
Older frames use the existing browser flow. Release AuthFrontend first.

---

## 🎯 What is Nexior

**Nexior is the open-source app that puts every major AI model behind one clean UI — and lets you self-host it or ship it as your own product.** Web, iOS, and Android from a single codebase (Vue 3.5 + Capacitor). No AI accounts to buy, no backend to build, no payment system to wire — use a single [AceData](https://platform.acedata.cloud?utm_source=github) key for all of them, and you're live.

- 🧠 **40+ models, 4 modalities, one app** — chat, image, music, video.
- 🖥️ **Self-host anywhere** — one-click Vercel, or `docker compose up`. Your data, your domain.
- 🔑 **One AceData key** — access all supported models with a single platform key.
- 💸 **Turn it into a business (optional)** — built-in user accounts, payments, and a referral/distribution system. Zero extra config.
- 📦 **MIT licensed** — fork it, brand it, ship it.

Custom capability names configured in site settings also appear in browser tab titles and sharing titles.

> Built and maintained by [AceDataCloud](https://platform.acedata.cloud?utm_source=github). Powers the live consumer app at [studio.acedata.cloud](https://studio.acedata.cloud?utm_source=github).

**Nexior 是把所有主流 AI 模型收进一个干净界面的开源应用 —— 可自托管,也可直接做成你自己的产品。** Web / iOS / Android 同一套代码(Vue 3.5 + Capacitor)。无需采购 AI 账号、无需搭后端、无需配支付:用一个 AceData key 直接全用,几分钟上线。

---

## ✨ Models in the box

| Modality                | Models                                                                      |
| ----------------------- | --------------------------------------------------------------------------- |
| 💬 **AI Chat**          | ChatGPT · Claude · Gemini · Grok · DeepSeek · Kimi                          |
| 🖼️ **AI Image**         | Midjourney · Flux · OpenAI Image · Seedream · NanoBanana           |
| 🎵 **AI Music & Voice** | Suno · ACE Music · Fish (TTS)                                                |
| 🎬 **AI Video**         | Veo · Kling · Seedance · Wan · Grok Video |

Suno includes Simple and Custom song creation, audio upload/recording, covers and extensions,
section replacement, vocals/accompaniment, mashups, Inspiration from 1–4 audio references,
remastering, stems, reusable voices, and custom models. Its lyrics editor supports Standard/Remi
and lyric mashups. Song exports include MP3, WAV, MP4, a standard `.mid` file, and aligned
lyrics with subtitle export. Vocal reference extraction uses a selected excerpt shorter than
30 seconds; full vocal/instrumental separation is available through stems. Failed generations
stay in the song list as compact placeholders; diagnostic details are available on demand.

Use **Delete task** on a Suno generation group to remove that task and all of its songs
from history, including after a refresh, just like GPT Image's generation-record deletion.
This retains media files, account credits, API keys, voices and custom models, and does
not cancel generation. A failed deletion restores the task so you can retry.

Open the **⋯** menu above media task results to **Jump to date** (or type `YYYY-MM-DD`),
**Load earlier**, or go **Back to latest**. A date opens records through that day in your local timezone;
continue scrolling up to browse earlier records, or clear the date chip to return to the latest.
The controls stay collapsed while browsing, and loading older records preserves your reading position.

ACE Music has a separate `/acemusic` workspace for idea-based songs, custom lyrics, a separately billed lyrics assistant, and paired MP3 results. Unconfirmed submissions retain their original idempotency key and settings for explicit recovery without duplicate tasks. Existing tasks recover from history after a refresh, and completed tracks remain playable when only part of a task succeeds. Site administrators can enable the capability; existing sites keep it disabled until configured. This interface requires the companion ACE Music API/catalog release.

AI usage is metered unless a capability is explicitly marked free. Check the current service pricing before generating.

If the latest chat reply fails or is interrupted, use **Retry** beside the error to resend the original question
and attachments. Partial output remains visible until you retry. Retries are manual, start a new generation,
and may incur additional usage charges; shared read-only conversations do not offer this action.

Saved accounts are available from the email row in the avatar menu. Hover or tap to
open the account list, then choose **Add account** or select a saved login. Accounts
are saved in this browser for the current site. Switching opens the home page with a
fresh session; open tabs follow the selected account. **Log Out** removes the current
saved login, while other saved accounts remain available in the avatar menu.

---

## ⚡ Quick start

### Option A — One-click deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://platform.acedata.cloud/documents/5b942c64-5612-4aab-ab3c-9e58b64cb069?utm_source=github)

### Option B — Docker (self-host)

```bash
git clone https://github.com/AceDataCloud/Nexior.git
cd Nexior
cp .env.example .env        # set your AceData key
docker compose up -d
# → http://localhost:8084
```

### Option C — Local dev

```bash
npm install
cp .env.example .env.local
npm run dev
```

Create an API key and review current pricing at **[platform.acedata.cloud](https://platform.acedata.cloud/?inviter_id=4c37bac7-d460-4d5e-8a72-8d5312050f2c&utm_source=github&utm_campaign=nexior)**. Full guides → [`docs/deploy/`](docs/deploy/).

---

## Scheduled tasks with one-time API keys / 一次展示 API Key 与定时任务

Studio uses short-lived API tokens to manage scheduled tasks. Existing cloud tasks keep their saved authorization. With `api-key-once` enabled for the signed-in holder, confirm creation or edit and save a task to replace its authorization under the original credential. Refreshing the page never migrates or renews tasks. Grants last at most 90 days and may end sooner. Edit and confirm again before expiry.

This rollout only enables cloud tasks. Local execution still requires an existing durable credential. There is no second user rollout. Deploy Auth and all AIChat2 workers before this client. Revoking a delegation stops new exchanges; an already issued API JWT may remain valid for up to 600 seconds.

已有云端任务沿用旧授权。云端定时任务沿用 `api-key-once` 的用户灰度，无需单独开启。使用原凭据编辑并确认保存，才会替换该任务的授权。刷新页面不会迁移或续期。授权最长 90 天，到期前请重新编辑并确认。本次不包含桌面本地执行，撤销后已签发的 API JWT 最多还可使用 600 秒。

## Help and feedback / 帮助与反馈

Configure the floating Support dialog in **Settings → Site → Customer support contacts**.
在“设置 → 站点 → 客服联系方式”配置右下角客服弹窗。[Configuration guide / 配置说明](docs/deploy/support.md)

---

## 🚀 Launch your own AI product (optional)

Nexior isn't just a client — it's a complete **AI-SaaS starter**. Every deployment ships with:

- 👤 **User system** — email login/registration, out of the box.
- 🎨 **Site branding** — assistant replies and shared conversations use your custom model icon, then your custom capability icon, with the default avatar used when neither is set.
- 💳 **Payments** — accept payments with zero extra config.
- 🤝 **Referral / distribution** — registered users bind permanently to the site owner; their spend pays you a commission. Withdraw anytime.

Deploy once, and `your-domain.com` is a revenue-ready AI product without separate provider accounts to manage. Hosting and AI usage costs depend on your deployment and selected services.

> 本系统支持客源绑定机制:每个网站的注册用户可永久绑定为站长的下级客户,其在平台的所有消费按分销比例返还到你的账户,可随时提现。

---

## 🖼️ Preview

| 💬 Chat (ChatGPT)                                 | 🖼️ Image (NanoBanana)                                   | 🎬 Video (Seedance)                                   | 🎵 Music (Suno)                                   |
| ------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| ![chat](https://cdn.acedata.cloud/52dff32e47.png) | ![nanobanana](https://cdn.acedata.cloud/930d011b58.png) | ![seedance](https://cdn.acedata.cloud/f0bf58571a.png) | ![suno](https://cdn.acedata.cloud/b64fe23e7c.png) |

> Try them all live → **[studio.acedata.cloud](https://studio.acedata.cloud?utm_source=github)**

---

### Connectors on mobile

Open **Profile → Console → Connectors**, or **+ → Connectors** in the chat composer.
OAuth connectors (including custom MCP servers), API-key connectors, and public
connectors are available on iOS, Android, and the official mobile website. Mobile
web authorization returns to the connector manager in the same tab. In the app,
finish authorization in the browser sheet, then dismiss it to refresh your connections.

Connections that capture browser login cookies require the ACE extension on a
computer. Complete setup there using the same account, then tap **Refresh** in
the phone's connection dialog. Browser-device methods can use a compatible paired
computer; that computer must be online when running browser actions.

Where the provider supports account lookup, connected OAuth, Cookie and personal-token
accounts show their name, avatar and public profile link. Choose **Refresh account profile**
from the account's **⋯** menu to update those details using the saved connection.

## 🧩 Tech stack

On iOS, Apple purchases are confirmed against their original order before credits
are delivered. If confirmation is delayed after payment, keep the order open;
the app retries confirmation of that purchase without starting another charge.
Avoid creating another order for the same credit pack while confirmation is pending.

Vue 3.5 · Vite 7 · TypeScript · Vuex 4 (per-service namespaced modules) · Element Plus · Capacitor 6 (iOS + Android) · OAuth SSO.

---

## 💛 Star us

If Nexior saved you a weekend of wiring AI providers together, give it a ⭐.
Stars don't pay rent — but they tell the next builder, the next agent, and the next contributor that this is worth their attention. One click, three seconds, a real signal.

<a href="https://star-history.com/#AceDataCloud/Nexior&Date">
  <img alt="Nexior star history" src="https://api.star-history.com/svg?repos=AceDataCloud/Nexior&type=Date" width="70%" />
</a>

---

## 🤝 Community & support

- 🔑 API key, pricing & docs: [platform.acedata.cloud](https://platform.acedata.cloud/?inviter_id=4c37bac7-d460-4d5e-8a72-8d5312050f2c&utm_source=github&utm_campaign=nexior)
- 💬 Discord: <https://discord.gg/f9GRuKCmRc>
- 🐦 Follow on X: [@acedatacloud](https://x.com/acedatacloud)
- 📧 Email: office@acedata.cloud
- 🆘 Support: <https://platform.acedata.cloud/support?utm_source=github>
- 🐛 Issues & PRs welcome.

## 📄 License

MIT © [AceDataCloud](https://platform.acedata.cloud?utm_source=github)

## Optional Solana wallet funding

For web builds, set `VITE_X402_USDC_FUNDING=bitpont` at build time to offer a SOL swap or a USDC bridge from Base in the x402 order dialog. The default is off. Only connected Solana wallets with a mainnet USDC requirement see the disclosure. The links open Bitpont without wallet or order data. Bitpont can earn route fees. Customers return to the dialog to pay separately.

## Automated tests

```sh
python3 -m unittest
```

CI discovers tests by filename instead of maintaining a per-file list. Add Python
tests as `test_*.py` in `scripts/`; no workflow change is needed.
Vue and Electron unit tests are discovered separately by `npm run test:run`;
desktop browser tests remain under `npm run test:e2e:desktop`.

## Homepage OAuth applications

Website homepage sections can request explicit user authorization to read existing ACE Data Cloud API Keys. See the [third-party integration guide](docs/integrations/studio-home-oauth.md) for Settings, PKCE and the embedded consent bridge.

## Legacy proxy removal

The retired Proxy service type and usage client are removed. The console shows
API usage only; existing API filters, details and export remain available.
