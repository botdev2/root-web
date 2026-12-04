// Every statement here is taken from the web app and the Hamrin server source.
// Change the code and this page has to change with it.

export const THESIS_TITLE = "The account is a key. The service is hosted.";
export const THESIS_DATE = "4 December 2026";
export const THESIS_LEAD =
  "/root on the web has no email and no password. The login is a wallet key that only you hold, and your chat allowance is read from the $PALM that key holds on Ethereum. Those two things are decentralized. The app, the chats, the model, and the git all run on servers. This page shows each one and what it can see.";

export const THESIS_NAV = [
  {
    title: "Thesis",
    items: [{ id: "claim", label: "What is decentralized" }],
  },
  {
    title: "How it works",
    items: [
      { id: "parts", label: "The parts" },
      { id: "signin", label: "Signing in" },
      { id: "turn", label: "One message" },
      { id: "agent", label: "Agent mode" },
      { id: "credits", label: "Credits" },
      { id: "limits", label: "Limits" },
      { id: "sees", label: "Who sees what" },
    ],
  },
  {
    title: "Guarding the wallet",
    items: [
      { id: "secrets", label: "Address, token, key" },
      { id: "prompts", label: "What you sign" },
      { id: "rules", label: "Eight rules" },
      { id: "trouble", label: "If it goes wrong" },
    ],
  },
];

export const CLAIM_YOURS = [
  {
    icon: "key",
    title: "The login",
    body: "An Ethereum key inside your wallet. No password exists to reset and no email exists to take over.",
  },
  {
    icon: "coin",
    title: "The allowance",
    body: "Read from the chain. 1,000 $PALM held or staked is 1 credit every 14 days. Nothing is spent.",
  },
  {
    icon: "wallet",
    title: "The tokens",
    body: "$PALM stays in your wallet the whole time. There is no deposit to withdraw.",
  },
];

export const CLAIM_HOSTED = [
  { icon: "monitor", title: "The app", body: "Files served from chat.useroot.sh." },
  { icon: "chat", title: "Chats, notes, and credit use", body: "One database on the Hamrin server, filed under your address." },
  { icon: "brain", title: "The model", body: "The Hamrin server passes each prompt to a model host run by another company." },
  { icon: "branch", title: "Git, builds, sites, and domains", body: "Ops, at ops.palmaierc.com." },
];

export const CLAIM_CASES = [
  {
    when: "PALM's servers go down",
    then: "The web app stops and your chats are out of reach. Your key and your $PALM are untouched.",
  },
  {
    when: "PALM refuses to serve an address",
    then: "It can. It cannot move that address's tokens or sign as it.",
  },
  { when: "You lose the key", then: "Nobody can restore the account. No reset exists." },
  { when: "Someone copies the key", then: "They can sign as you and move your tokens, and nobody can undo it." },
];

export const MAP_LEGEND = [
  "Your wallet signs a message. The key never leaves the wallet.",
  "The browser downloads the app from chat.useroot.sh. That server only hands out files.",
  "Chats, notes, and credits go to the Hamrin server with your address and session token.",
  "Sign-in, Hub git, commands, publishing, and domains go to Ops.",
  "The Hamrin server asks Ops whose session token it was given.",
  "The Hamrin server sends the prompt to the model host under its own key.",
  "The Hamrin server reads your $PALM balance and stake from Ethereum.",
  "The browser reads balances from a public Ethereum node. A trade is a transaction, and the wallet shows it to you before it is sent.",
];

const WALLET = { id: "wallet", label: "Wallet", icon: "wallet", tone: "you" };
const BROWSER = { id: "browser", label: "Browser", icon: "monitor", tone: "you" };
const OPS = { id: "ops", label: "Ops", icon: "server", tone: "palm" };
const HAMRIN = { id: "hamrin", label: "Hamrin server", icon: "chat", tone: "palm" };
const CHAIN = { id: "chain", label: "Ethereum", icon: "link", tone: "out" };
const MODEL = { id: "model", label: "Model host", icon: "brain", tone: "out" };

export const SEQ_SIGNIN = {
  actors: [WALLET, BROWSER, OPS],
  steps: [
    { from: "browser", to: "wallet", label: "Connect", detail: "The wallet shares your address. Ethereum mainnet only." },
    { from: "browser", to: "ops", code: "POST /api/auth/nonce", detail: "Sends the address." },
    { from: "ops", to: "browser", label: "A one-time message", detail: "It names your address. The app stops if it names another." },
    { from: "browser", to: "wallet", label: "Sign this message", detail: "No fee. Nothing moves." },
    { from: "wallet", to: "browser", label: "Signature" },
    { from: "browser", to: "ops", code: "POST /api/auth/verify", detail: "Address and signature." },
    { from: "ops", to: "browser", label: "Asks for the authenticator code", detail: "Six digits. The first sign-in sets the authenticator up." },
    { from: "browser", to: "ops", code: "POST /api/auth/factor", detail: "The code." },
    { from: "ops", to: "browser", label: "Session token" },
    {
      from: "browser",
      to: "browser",
      label: "Keeps the token in this browser",
      detail: "On the next visit Ops confirms it still belongs to your address, and no new signature is needed.",
    },
  ],
};

export const SEQ_TURN = {
  actors: [BROWSER, HAMRIN, OPS, CHAIN, MODEL],
  steps: [
    {
      from: "browser",
      to: "hamrin",
      code: "POST /v1/chat/turn",
      detail: "Your text, the mode, the project name, file excerpts, your address, and the session token.",
    },
    {
      from: "hamrin",
      to: "ops",
      code: "GET /api/auth/me",
      detail: "Whose token is this? Remembered for 60 seconds. If it is not your address the request ends.",
    },
    { from: "hamrin", to: "chain", label: "Reads $PALM held and staked", detail: "From a public node. Remembered for 10 minutes." },
    { from: "hamrin", to: "hamrin", label: "Works out the credits left", detail: "With none left the request ends here." },
    {
      from: "hamrin",
      to: "model",
      label: "The prompt",
      detail: "Instructions, the earlier turns that fit, and your message. Sent with Hamrin's key from Hamrin's server, so the model host does not get your IP address.",
    },
    { from: "model", to: "hamrin", label: "The answer and a token count" },
    { from: "hamrin", to: "hamrin", label: "Charges the tokens and saves both turns", detail: "Filed under your address." },
    { from: "hamrin", to: "browser", label: "The reply", detail: "Answer, reasoning, context used, and credits left. It arrives whole, not streamed." },
  ],
};

export const SEQ_AGENT = {
  actors: [BROWSER, HAMRIN, OPS],
  steps: [
    { from: "hamrin", to: "browser", label: "A reply that ends in a tool block", detail: "For example write_file or run_command." },
    { from: "browser", to: "browser", label: "Reads the block and runs each tool itself" },
    { from: "browser", to: "ops", code: "POST …/files", detail: "Commits the files to your Hub repository." },
    { from: "browser", to: "ops", code: "POST …/run", detail: "Runs the command inside the repository. It stops after 2 minutes." },
    { from: "ops", to: "browser", label: "Output and exit code" },
    { from: "browser", to: "hamrin", label: "The results, as the next turn" },
    { from: "hamrin", to: "browser", label: "More tools, or the final answer", detail: "Up to 8 rounds for one request." },
  ],
};

export const CREDIT_RULE = [
  { value: "1,000", unit: "$PALM", note: "held or staked" },
  { value: "1", unit: "credit", note: "every 14 days" },
  { value: "2,000,000", unit: "tokens", note: "of model text" },
];

export const CREDIT_POOLS = [
  {
    title: "Window credits",
    amount: "From your $PALM",
    body: "Reset every 14 days. The windows are fixed blocks counted from 5 January 2026 UTC, the same for every wallet. At most 10,000,000 $PALM is counted.",
  },
  { title: "Welcome credits", amount: "0.5 credit", body: "Given once to each wallet. They do not reset." },
  { title: "Achievement credits", amount: "2,000 points = 1 credit", body: "Earned from daily challenges. They do not reset." },
];

export const CREDIT_NOTES = [
  "A turn costs the tokens of the whole prompt plus the answer, as counted by the model host. Earlier turns are sent again each time, so a long chat costs more per message.",
  "The balance is read and never spent. Move or sell the $PALM and the allowance follows within 10 minutes.",
  "Credits are not sold. Hosting plans and domain names are paid for separately, at Ops.",
];

export const LIMITS = [
  { value: "10", label: "chats kept per wallet", note: "Opening an 11th deletes the oldest." },
  { value: "400", label: "messages kept per chat" },
  { value: "8,192", label: "tokens of context", note: "Older turns drop out. A full chat is archived." },
  { value: "12,000", label: "characters per message" },
  { value: "8", label: "tool rounds per request" },
  { value: "6", label: "web lookups per question" },
  { value: "3", label: "Hub repositories per wallet" },
  { value: "2 min", label: "per command" },
  { value: "5", label: "model calls at once", note: "Across everyone. A sixth is refused until one ends." },
];

export const SEES = {
  cols: ["Your browser", "Ops", "Hamrin server", "Model host", "Anyone"],
  rows: [
    { label: "Seed phrase or private key", cells: ["no", "no", "no", "no", "no"] },
    { label: "Session token", cells: ["yes", "yes", "yes", "no", "no"] },
    { label: "Address, $PALM balance, and stake", cells: ["yes", "yes", "yes", "part", "yes"] },
    { label: "Your messages and the answers", cells: ["yes", "no", "yes", "yes", "no"] },
    { label: "Files in your Hub repositories", cells: ["yes", "yes", "part", "part", "no"] },
    { label: "Your IP address", cells: ["yes", "yes", "yes", "no", "no"] },
  ],
  notes: [
    "The key stays inside the wallet app or device. The page receives signatures and nothing else.",
    "Ops and the Hamrin server are separate services, both run by PALM. The model host is another company.",
    "The model host sees your address when a Hub project is open, because the repository's name starts with it.",
    "The Hamrin server and the model host see the files the agent reads, and short excerpts of the open project.",
    "Chats are stored as plain text under your address.",
    "Anyone can open chat.useroot.sh/id/<address> and see its $PALM balance, stake, and six months of $PALM transfers.",
  ],
};

export const SECRETS = [
  {
    tone: "out",
    icon: "eye",
    title: "Address",
    sample: "0x7a3f…c91e",
    rows: [
      ["Where it is", "On the chain, for everyone."],
      ["What it can do", "Be looked up. It cannot sign, spend, or open a session."],
      ["If it gets out", "Nothing is lost. People can see its holdings and transfers."],
    ],
  },
  {
    tone: "palm",
    icon: "id",
    title: "Session token",
    sample: "issued by Ops at sign-in",
    rows: [
      ["Where it is", "In this browser's storage, and at Ops."],
      ["What it can do", "Read your chats, spend credits, change your repositories and sites. It cannot move tokens."],
      ["If it gets out", "Someone is you on /root and Ops for as long as Ops accepts that token."],
    ],
  },
  {
    tone: "danger",
    icon: "key",
    title: "Seed phrase or private key",
    sample: "•••• •••• •••• ••••",
    rows: [
      ["Where it is", "Only in your wallet, and on your backup."],
      ["What it can do", "Sign as you, and move every token in the wallet."],
      ["If it gets out", "It cannot be changed. You move to a new wallet."],
    ],
  },
];

export const PROMPTS = [
  {
    tone: "you",
    kind: "Message",
    title: "Sign in to /root",
    lines: [
      ["Shows", "Text that names your address"],
      ["Network fee", "None"],
      ["Moves funds", "No"],
    ],
    verdict: "Expected on chat.useroot.sh when your wallet connects or you press Sign in.",
  },
  {
    tone: "danger",
    kind: "Transaction",
    title: "Swap or approve",
    lines: [
      ["Shows", "An amount and a contract"],
      ["Network fee", "Gas"],
      ["Moves funds", "Yes"],
    ],
    verdict: "Only after you press Sign swap on Trades. Otherwise reject it.",
  },
];

export const PROMPT_NOTE =
  "The web app asks the wallet for a transaction in one place. On Trades you set a price for a $PALM and ETH swap. When the price is reached the page asks, and Sign swap sends the swap to Uniswap, with an approval for the exact amount first when you sell.";

export const RULES = [
  {
    icon: "wallet",
    title: "Use a wallet only for /root",
    body: "Its address is public, with its balance and transfers on the /id page. Keep savings in another one.",
  },
  {
    icon: "lock",
    title: "Keep the seed on paper",
    body: "The app has no field for a seed phrase. A page or a person asking for one is not /root.",
  },
  {
    icon: "link",
    title: "Open chat.useroot.sh yourself",
    body: "Type it or use your bookmark, and read the address bar before you sign. Do not sign from a link someone sent.",
  },
  {
    icon: "eye",
    title: "Read the wallet prompt",
    body: "A sign-in shows no fee and no amount. If it shows either and you did not just press Sign swap on Trades, reject it.",
  },
  {
    icon: "shield",
    title: "Keep the authenticator",
    body: "Signing in to Ops takes the wallet's signature and the authenticator's code. Store it apart from the seed.",
  },
  {
    icon: "monitor",
    title: "Sign out on a shared computer",
    body: "Use Sign out on the Ops tab. Disconnecting the wallet leaves the session token in the browser.",
  },
  {
    icon: "chat",
    title: "Keep secrets out of chat",
    body: "Messages are stored on the Hamrin server and sent to the model host. Do not paste keys or passwords.",
  },
  {
    icon: "user",
    title: "Fund it without your name",
    body: "A withdrawal from an exchange account in your name ties the address to you. So does posting it on a profile.",
  },
];

export const TROUBLE = [
  {
    tone: "danger",
    icon: "warn",
    title: "Someone saw your seed",
    steps: [
      "Make a new wallet.",
      "Unstake and move your $PALM to it. The credits follow the tokens.",
      "Delete the chats you would not want read.",
      "Chats, repositories, and sites stay under the old address. Move what you need by hand.",
    ],
  },
  {
    tone: "palm",
    icon: "key",
    title: "You lost the key and have no backup",
    steps: [
      "No reset exists, at PALM or at Ops.",
      "The $PALM in that wallet cannot be reached.",
      "Start a new wallet and back the seed up before you fund it.",
    ],
  },
  {
    tone: "out",
    icon: "info",
    title: "A prompt you did not expect",
    steps: [
      "Reject it.",
      "Read the address bar. A sign-in comes from chat.useroot.sh or ops.palmaierc.com.",
      "Close the page and open the site again from your own bookmark.",
    ],
  },
];
