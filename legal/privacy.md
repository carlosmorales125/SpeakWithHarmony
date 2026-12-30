---
title: 'Privacy Policy'
version: '2026-12-30'
effective_date: '2026-12-30'
summary: 'The first version.'
draft: false
---

This policy explains what happens to your information when you use the SpeakWithHarmony desktop app ("Harmony") and the website speakwithharmony.com. Both are made by **Quanhex LLC** ("Quanhex", "we", "us"), Roswell, Georgia, USA.

## 1. The short version

- **No account, no telemetry, no analytics.** Harmony doesn't tell us how you use her. You can share your email address with us if you like.
- **Your lessons stay on your computer.** We never receive them.
- **What you say goes to the AI you choose.** If that AI is on the internet, your words leave your computer. Harmony shows which one it is.
- **Your voice is never saved and never leaves your computer.** Only the text of what you said goes to your AI.

## 2. What stays on your computer

Harmony keeps everything in one folder:

- Windows: `%APPDATA%\SpeakWithHarmony`
- macOS: `~/Library/Application Support/SpeakWithHarmony`
- Linux: `~/.config/SpeakWithHarmony`

It holds your lessons, the words you learned, the estimates of your level, your settings, your keys and the speech models you downloaded.

**Encryption.** Lessons, words, levels and settings are in an encrypted database. Its key, your OpenRouter key and the key of a server you set up are protected by your system: Keychain on macOS, the Data Protection API on Windows, and the secret service on Linux. On Linux without a keyring, Harmony can't encrypt the database and saves a key only if you ask for it.

## 3. When information leaves your computer

### Your AI

Each time you send a message, Harmony sends one request to the AI you chose. It holds:

- your message, and up to 24 earlier turns of the same lesson;
- the two languages, what the lesson is doing, your estimated level, and the words you are practising.

After a lesson, Harmony sends its text once more to the same AI, to find the words worth remembering. Messages Harmony didn't treat as part of the lesson, such as something about a crisis, aren't in that second request.

Where it goes:

- **On your computer** (Ollama, LM Studio or another server at an address on your computer). Nothing leaves it, unless you choose a model that the program itself runs on the internet, such as Ollama's cloud models.
- **On another server you set up.** Requests go to the address you entered.
- **OpenRouter** (openrouter.ai), which passes each request to the provider of the model you chose. When you sign in, Harmony receives a key from OpenRouter, checks it, and reads the list of models and prices. OpenRouter and the model providers handle your requests under their own privacy policies. **Free models may log your requests or use them for training**, depending on the provider and on your [OpenRouter privacy settings](https://openrouter.ai/settings/privacy). Quanhex never receives these requests.

**If you change to another AI**, Harmony doesn't send it the lessons you had before, unless the new one runs on your computer. Your level and the words you are practising do go to it.

Don't tell Harmony things you wouldn't want your AI provider to read, such as passwords, ID numbers or payment details.

### Your microphone

- Harmony uses your microphone only after you press "Talk" or test it. You turn it off with the same button, and it goes off when you leave the lesson or close Harmony.
- Speech is turned into text on your computer, in memory. The sound is never written to a file or a log, and never sent anywhere.
- What Harmony heard is shown before it is sent, for about two seconds, so you can change it.

### Speech model downloads

Harmony's voice and hearing are downloaded only when you ask for them, from Hugging Face (`huggingface.co`) and GitHub (`github.com`) and the servers they use to deliver files. Those companies see your IP address and which file you asked for. Harmony checks each file against a fingerprint she ships with.

### Updates

An installed copy of Harmony checks GitHub (`github.com`) for new versions when it starts and once a day. GitHub sees your IP address and the version you have. Every copy of Harmony sends the same ID, so GitHub can't use it to recognize yours. You can turn the checks off under About.

### Your email

You can share your email address with us, under About in Harmony or on our website. You don't need to, and Harmony works the same without it. If you do, we store the address, when you shared it, which version of the consent text you saw, whether it came from the app or the website, and your interface language. We use it to know who uses Harmony, and may occasionally email you about important updates. We don't sell or share it.

It is stored by Cloudflare, which hosts our sign-up service. Cloudflare uses your IP address to limit repeated tries; we don't store it. On the website, Cloudflare Turnstile also checks that you are a person, under [Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/). Turnstile loads only when you start using that form.

To take your address back, use About → "Take my email back" on the computer you shared it from, or write to us. "Delete everything" doesn't delete it from our list, so take it back first.

### Tips

If you send a tip, you pay on Stripe's page, under [Stripe's privacy policy](https://stripe.com/privacy). Harmony and our website never see your payment details. We receive only what Stripe shares with merchants, such as your name, email and the amount.

### Links

Links in Harmony open in your own browser.

## 4. Your choices

- **Look and correct.** Progress shows the words and levels Harmony remembers. You can remove a word, or everything she knows about a language.
- **Delete.** About → "Delete everything" deletes your lessons, words, settings, keys and the downloaded speech models from this computer.
- **Uninstalling** Harmony doesn't delete her folder. Use "Delete everything" first, or delete the folder yourself.

What you already sent to an online AI is with that provider. Ask them to delete it.

## 5. Our website

- **No cookies, analytics or trackers.**
- **Your language.** If you pick a language, your browser remembers it in its local storage. That stays on your device.
- **Hosting.** The site is hosted by Cloudflare. Like any web host, Cloudflare processes your IP address to deliver the pages and protect the site.
- **Downloads.** Download links point to GitHub, which sees your IP address when you download.

## 6. Children

Harmony and the website aren't meant for anyone under 16, and we don't knowingly collect information from them.

## 7. Your rights

Your lessons stay on your computer and under your control, and we never receive them. If you share your email address or write to us, we have that address and what you wrote. You can ask us for access to them, or to correct or delete them. In the European Economic Area and the UK you can also complain to your data protection authority. We don't sell or share personal information.

## 8. Changes to this policy

**We may change this policy at any time, and by accepting it you agree to that.** Each version has a date at the top. When it changes, we notify you in Harmony: a version of Harmony with a new policy shows you a summary of what changed and asks you to accept it before you go on. If you don't accept it, stop using Harmony. The newest version is always on our website.

## 9. Contact

- Quanhex LLC, Roswell, Georgia, USA
- Email: [carlos@quanhex.com](mailto:carlos@quanhex.com)
