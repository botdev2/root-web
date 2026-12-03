export const THESIS_TITLE = "Your wallet is your account";
export const THESIS_DATE = "3 December 2026";
export const THESIS_LEAD =
  "/root has no usernames and no passwords. You sign in by signing a message with a wallet, and whoever holds that wallet's key is the account. That is what makes it decentralized. It is also why guarding the key is the whole of your account security.";

export const THESIS_SECTIONS = [
  { id: "controls", label: "What the key controls" },
  { id: "pair", label: "Address vs key" },
  { id: "map", label: "Where things live" },
  { id: "who", label: "Who can do what" },
  { id: "sign", label: "Safe signing" },
  { id: "guard", label: "Six rules" },
  { id: "trouble", label: "If it goes wrong" },
];

export const THESIS_CONTROLS = [
  { icon: "chat", title: "Chats", body: "Every session opens with a signature." },
  { icon: "coin", title: "Credits", body: "Hamrin credits come from the $PALM this address holds or stakes." },
  { icon: "branch", title: "Hub repos", body: "Git repositories belong to the address." },
  { icon: "globe", title: "Sites and domains", body: "Ops publishes and aims them for the signed-in wallet." },
];

export const THESIS_PAIR = [
  {
    tone: "public",
    icon: "eye",
    title: "Address",
    sample: "0x7a3f…c91e",
    analogy: "Like a mailbox number",
    points: ["Anyone can look it up", "Shows holdings, stake, and your /id page", "Cannot sign anything"],
    verdict: "Public. Share it on purpose.",
  },
  {
    tone: "danger",
    icon: "key",
    title: "Seed phrase / private key",
    sample: "•••• •••• •••• •••• ••••",
    analogy: "Like the only key to the house",
    points: ["Signs as you", "Spends your credits, owns your repos and sites", "A copy can never be taken back"],
    verdict: "Secret. Never type it into a site or chat.",
  },
];

export const THESIS_MAP = [
  {
    tone: "you",
    icon: "key",
    title: "Held by you",
    sub: "Decentralized",
    items: ["The key and every signature", "Ownership of credits, repos, and sites", "Prompts to Ollama on your own PC (Windows app)"],
  },
  {
    tone: "host",
    icon: "server",
    title: "Run by a host",
    sub: "Hosted",
    items: ["Hamrin web chat reads the prompts you send it", "Ops stores Hub git, builds sites, and keeps logs", "Domains Ops registers are in Ops's name, aimed by your wallet"],
  },
  {
    tone: "public",
    icon: "eye",
    title: "Public to everyone",
    sub: "On chain",
    items: ["Your address", "$PALM holdings and stake", "chat.useroot.sh/id/<address>"],
  },
];

export const THESIS_WHO = {
  cols: ["You", "Hamrin & Ops", "Anyone"],
  rows: [
    { label: "Sign in and act as you", cells: ["yes", "no", "no"] },
    { label: "Read prompts sent on the web", cells: ["yes", "yes", "no"] },
    { label: "Read prompts sent to local Ollama", cells: ["yes", "no", "no"] },
    { label: "See your address and holdings", cells: ["yes", "yes", "yes"] },
    { label: "Recover a lost key", cells: ["backup", "no", "no"] },
  ],
  foot: "Anyone who has your seed counts as “You”. “Backup” means only from your own seed backup.",
};

export const THESIS_SIGN = [
  {
    tone: "safe",
    kind: "Signature request",
    title: "Sign in to /root",
    lines: [
      ["Site", "chat.useroot.sh"],
      ["Network fee", "None"],
      ["Moves funds", "No"],
    ],
    button: "Sign",
    verdict: "Safe when you opened the site yourself.",
  },
  {
    tone: "danger",
    kind: "Transaction",
    title: "Approve or send tokens",
    lines: [
      ["Site", "Check it"],
      ["Network fee", "Gas"],
      ["Moves funds", "Yes, or lets someone else"],
    ],
    button: "Confirm",
    verdict: "Stop unless you meant to pay or trade.",
  },
];

export const THESIS_STEPS = [
  { icon: "wallet", title: "Use a separate wallet", body: "One address for /root and Ops. Keep savings, your ENS name, and exchange withdrawals elsewhere." },
  { icon: "lock", title: "Keep the seed offline", body: "Paper or metal, stored away from the laptop. Never in a chat, note, screenshot, cloud doc, or website." },
  { icon: "link", title: "Check where you are", body: "Sign only in the /root Windows app or on chat.useroot.sh that you opened, not from a link someone sent." },
  { icon: "eye", title: "Read before you sign", body: "Signing in costs nothing and moves nothing. A fee, an approval, or an amount means a payment." },
  { icon: "user", title: "Keep your name off it", body: "Funding it from an exchange account in your name, or posting it on a named profile, links it to you." },
  { icon: "shield", title: "Lock the computer", body: "An unlocked wallet on a shared machine signs for whoever sits down next." },
];

export const THESIS_TROUBLE = [
  {
    tone: "danger",
    icon: "warn",
    q: "Someone saw your seed",
    steps: ["Make a new wallet now", "Move your $PALM to it (unstake first if needed)", "Treat the old address as no longer yours alone"],
  },
  {
    tone: "host",
    icon: "key",
    q: "You lost the key and have no backup",
    steps: ["No one can reset it, not PALM and not Ops", "Start a new wallet", "Back up the new seed before you use it"],
  },
  {
    tone: "public",
    icon: "info",
    q: "Someone asks for your seed",
    steps: ["It is a scam, every time", "/root only ever asks for a signature", "Close the page"],
  },
];
