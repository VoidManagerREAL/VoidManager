// /faq answers. Short, and they point at the place in VoidManager where the thing lives.
export const FAQ = {
  install: {
    title: "Installing VoidManager",
    text: "Download **VoidManager-Setup.exe** with `/download` and run it. It installs for your Windows user only, so it needs no admin rights. VoidManager then opens on its own.",
  },
  smartscreen: {
    title: "Windows says it protected my PC",
    text: "That's SmartScreen: it warns about any new app that few people have run yet. Click **More info**, then **Run anyway**. Every release's SHA-256 is on its release page if you want to check the file.",
  },
  safe: {
    title: "Are my accounts safe?",
    text: "Your cookies never leave your PC: VoidManager keeps them encrypted with Windows' own encryption (and your master password, if you set one). Nothing is uploaded, and VoidManager talks only to Roblox. Never share your cookies or your `.ROBLOSECURITY` with anyone, here included.",
  },
  multi: {
    title: "Running several clients",
    text: "Add your accounts (Accounts › Add account), pick the ones you want and press **Play**. VoidManager handles the multi-instance part. Boost (on the left) keeps many clients light: a RAM trimmer and a CPU limiter.",
  },
  phone: {
    title: "VoidManager on your phone",
    text: "Settings › Phone explains it step by step: put up your own small VoidManager server (free on Render), paste its address, then pair your phone by scanning the code. Everything between your phone and PC is end-to-end encrypted.",
  },
  macros: {
    title: "Macros",
    text: "Macros (on the left) press keys, type text, click and wait in the clients you pick: once, a few times, or every few minutes while you're away. Set a stop-all key; locking VoidManager also stops them.",
  },
  update: {
    title: "Updating",
    text: "VoidManager checks for updates by itself and offers them on Home. Every update is signed, and VoidManager refuses one that isn't. You can also run the newest installer over your copy: your accounts stay.",
  },
};

export const FAQ_CHOICES = Object.entries(FAQ).map(([value, f]) => ({ name: f.title, value }));
