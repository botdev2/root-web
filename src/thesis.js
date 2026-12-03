export const THESIS_SERIES = "Thesis";
export const THESIS_TITLE = "The account is a key";
export const THESIS_AUTHOR = "PALM";
export const THESIS_DATE = "3 December 2026";
export const THESIS_KEYWORDS = "wallet; signature; custody; Hub; $PALM; session";
export const THESIS_BOOK = "The account is a key";
export const THESIS_LABEL = "Thesis";

export const THESIS_ABSTRACT =
  "Decentralization in /root is the custody of the account. The thing that opens a chat, spends Hamrin credits, owns a Hub repository, and aims a site is an Ethereum key the operator holds. There is no email to recover it and no password database that can mint a second copy. Hosted pieces remain hosted: Hamrin runs on a server, and Ops runs the git, the build, and the box. Those hosts can see a session. They cannot sign as the operator. Guarding the wallet is therefore the whole of account security. The address is public. The key must not be.";

export const THESIS_CARDS = [
  { icon: "key", title: "Key", body: "Signs the session. Whoever holds it is the account." },
  { icon: "wallet", title: "Address", body: "Public. Holdings, stake, and /id are readable." },
  { icon: "server", title: "Host", body: "Hamrin and Ops run the service. They do not hold the key." },
];

export const THESIS_DOC = {
  series: THESIS_SERIES,
  title: THESIS_TITLE,
  author: THESIS_AUTHOR,
  date: THESIS_DATE,
  keywords: THESIS_KEYWORDS,
  abstract: THESIS_ABSTRACT,
  book: THESIS_BOOK,
  label: THESIS_LABEL,
  cards: THESIS_CARDS,
  chapters: null,
};

export const THESIS = [
  {
    id: "claim",
    num: "1",
    title: "The claim",
    icon: "book",
    body: [
      "A decentralized account is one that a vendor cannot reissue. /root takes that requirement literally. The operator connects a wallet and signs a message. The signature is the session. It is not a transaction and it spends no gas. From then on, chats, credits, Hub repositories, sites, and domain aim follow that address. There is no username, no password, and no recovery email.",
      "That is the decentralization. Control sits with the key. A host can refuse a request, lose a disk, or show a prompt it was sent. It cannot produce a valid signature for an address whose key it does not have, and it cannot attach the work to a legal name the operator never gave it.",
    ],
    note: {
      kind: "info",
      title: "What this page is",
      body: "A product thesis, dated 3 December 2026. It is not legal advice. The longer privacy note is at /paper.",
    },
  },
  {
    id: "held",
    num: "2",
    title: "What the key holds",
    icon: "wallet",
    body: [
      "The same address is the owner everywhere the harness acts. Hamrin credits are derived from $PALM held or staked by that address: one thousand PALM yields one credit for a fourteen-day window, and a new wallet receives 0.5 credits once. Hub repositories are git addressed by the wallet, so a GitHub username is optional. A site published through Ops is aimed by the wallet that signed in. The public page at chat.useroot.sh/id/<address> shows the address to anyone who has it.",
      "The chain already publishes holdings and stake. The product adds the work those holdings unlock. Privacy of the person is a separate choice, described in /paper. Custody is not. If someone else can sign, they are you, for every one of those surfaces.",
    ],
    table: {
      caption: "Table 1. What follows the signing address.",
      cols: ["Surface", "Who can act"],
      rows: [
        ["Session", "Any holder of the key"],
        ["Hamrin credits", "The address that holds or stakes $PALM"],
        ["Hub repositories", "The wallet that owns them"],
        ["Ops site and domain aim", "The wallet signed into Ops"],
        ["PALM ID page", "Anyone who knows the address can read it"],
      ],
    },
  },
  {
    id: "hosts",
    num: "3",
    title: "What stays on a host",
    icon: "server",
    body: [
      "The key does not make the servers disappear. On the web, Hamrin 1.0 receives the prompt. Ops stores the Hub repositories, builds the site, and keeps the logs. A domain Ops registers is in Ops's name at the registry, aimed by the wallet. Those are ordinary hosted services with a decentralized account in front of them.",
      "The Windows harness can send generation to Ollama on the same machine. That path does not need to copy the prompt to Hamrin. It is the configuration for work that should not leave the computer. The web path is the configuration for work that is being published. Signing in with a wallet does not turn the second path into the first.",
    ],
    note: {
      kind: "warn",
      title: "A host still sees what you send it",
      body: "Hamrin sees the web prompt. Ops sees the session, the repo, and the site logs. The key stops them from signing. It does not stop them from reading what arrived.",
    },
  },
  {
    id: "guard",
    num: "4",
    title: "Guard the wallet that acts",
    icon: "shield",
    body: [
      "Use one address for this work. Keep the treasury, the public ENS name, and the exchange withdrawal address somewhere else. An address reused from a public profile has already named the work.",
      "The seed and the private key stay offline. The harness never asks for them. It asks for a signature. A page, a chat, a note, or a screenshot that asks for the seed is not the product. Anyone who receives the seed receives the chats, the credits, the repositories, and the sites.",
      "Read the request before you sign. A session signature spends nothing. A request that moves tokens, or that sets an approval, is a different act. Sign it only when that is what you meant to do. Sign the session only in the Windows app, or on chat.useroot.sh, that you opened yourself.",
      "The address is safe to be seen and unsafe to treat as a secret identity. Anyone can look up holdings, stake, and the PALM ID page. They still cannot sign. Do not fund the working wallet straight from an exchange account in your own name if the point of a separate address is to stay unlinked, and do not paste the address under your real name.",
      "Back the seed in a place that is not the laptop. If the key is lost, the account is lost. There is no support desk that can email you back in, because that desk would be a second copy of the key. Lock the machine. A signature made on a shared computer is a signature by the next person who can reach the unlocked wallet.",
    ],
    note: {
      kind: "hint",
      title: "Handing the work to someone else",
      body: "The address lets them watch. The key lets them act. Give the first on purpose. Never give the second.",
    },
    table: {
      caption: "Table 2. Rules for the wallet that does the work.",
      cols: ["Do", "Do not"],
      rows: [
        ["Keep a separate address for /root and Ops", "Reuse the treasury or a public ENS"],
        ["Sign a session message you have read", "Sign a token transfer you did not intend"],
        ["Leave the seed offline", "Paste the seed into chat, a note, or a site"],
        ["Back the seed outside the laptop", "Expect email recovery"],
        ["Treat the address as public", "Treat the address as anonymous by itself"],
      ],
    },
  },
];

THESIS_DOC.chapters = THESIS;
