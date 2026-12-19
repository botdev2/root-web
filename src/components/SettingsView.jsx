import { useEffect, useMemo, useState } from "react";
import Pager, { usePaged } from "./Pager.jsx";
import { THEMES, WALLPAPERS } from "../themes.js";
import { useAppState } from "../AppState.jsx";
import { useLayout } from "../layout.jsx";
import { useIdentity } from "../Identity.jsx";
import { formatModelLabel, LOCAL_QWEN_ID } from "../models.js";
import {
  canUseLocalQwen,
  probeLocalQwen,
  readLocalQwenToken,
  writeLocalQwenToken,
} from "../localQwen.js";
import { Page, Card, Tabs, Row, Toggle, Ghost, Section, Field, Primary } from "./ui.jsx";
import DataPrivacyPanel from "./DataPrivacyPanel.jsx";

const TABS = [
  { id: "general", label: "General" },
  { id: "appearance", label: "Appearance" },
  { id: "models", label: "Models" },
  { id: "subscriptions", label: "Subscriptions" },
  { id: "imagegen", label: "ImageGen" },
  { id: "video", label: "Video" },
  { id: "privacy", label: "Privacy" },
  { id: "network", label: "Network" },
  { id: "advanced", label: "Advanced" },
  { id: "debug", label: "Debug" },
];

const FONTS = [
  { id: "palm", label: "PALM", detail: "Default /root UI font" },
  { id: "inter", label: "Inter", detail: "Clean sans-serif alternative" },
  { id: "system", label: "System", detail: "Browser default sans-serif" },
];


export default function SettingsView({ theme, onTheme, wallpaperId, onWallpaper, initialTab, onPrompt, onLayout, onDemo, marketOn = false, onMarket }) {
  const { custom, reset: resetLayout } = useLayout();
  const { project, model, setModel, fontId, setFontId, notice, prefs, togglePref, setPrefs, videos, upsertVideo, deleteVideo } = useAppState();
  const { isConnected, openLogin, address } = useIdentity();
  const abe = canUseLocalQwen(address);
  const [localToken, setLocalToken] = useState(() => readLocalQwenToken());
  const [localHealth, setLocalHealth] = useState(null);
  const [tab, setTab] = useState(initialTab || "appearance");
  const [imagePrompt, setImagePrompt] = useState("");
  const [videoId, setVideoId] = useState(videos[0]?.id || "");
  const flags = prefs;
  const toggle = (key) => togglePref(key);

  useEffect(() => {
    if (!abe && model === LOCAL_QWEN_ID) setModel("glm-5.2:cloud");
  }, [abe, model, setModel]);

  useEffect(() => {
    if (tab !== "models" || !abe) return undefined;
    let cancelled = false;
    probeLocalQwen().then((health) => {
      if (!cancelled) setLocalHealth(health);
    });
    return () => {
      cancelled = true;
    };
  }, [tab, abe]);

  const [look, setLook] = useState("");
  const [scheme, setScheme] = useState("all");
  const needle = look.trim().toLowerCase();
  const themeList = useMemo(
    () =>
      THEMES.filter((item) => {
        if (scheme !== "all" && item.isDark !== (scheme === "dark")) return false;
        if (!needle) return true;
        return (item.name + " " + item.description + " " + (item.isDark ? "dark" : "light")).toLowerCase().includes(needle);
      }),
    [needle, scheme],
  );
  const wallList = useMemo(
    () => WALLPAPERS.filter((item) => !needle || (item.name + " " + (item.detail || "")).toLowerCase().includes(needle)),
    [needle],
  );
  const themePaged = usePaged(themeList, 9, { resetKey: needle + "|" + scheme, startIndex: Math.max(0, themeList.findIndex((item) => item.id === theme.id)) });
  const wallPaged = usePaged(wallList, 8, { resetKey: needle, startIndex: Math.max(0, wallList.findIndex((item) => item.id === wallpaperId)) });

  return (
    <Page wide={tab !== "privacy"} full={tab === "privacy"}>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === "general" && (
        <Card>
          <Row label="Workspace" value={`${project.label} · ${project.remote}`} />
          <Row label="Default model" value={isConnected ? formatModelLabel(model) : "Log in"} />
          <Row label="Auto-Prompt" value="Rewrite asks into a brief">
            <Toggle on={flags.autoprompt} onClick={() => toggle("autoprompt")} />
          </Row>
          <Row label="Web access" value="Let Hamrin search the web and read pages. Lookups run through the harness server, not your browser.">
            <Toggle on={flags.web !== false} onClick={() => toggle("web")} />
          </Row>
          <Row label="Interface layout" value={custom ? "Customized. Drag items, hide them, or dock the sidebar, header and composer on another edge." : "Drag and drop the sidebar, header and composer controls wherever you like."}>
            <div className="flex shrink-0 gap-1.5">
              <Ghost onClick={onLayout}>Arrange</Ghost>
              {custom && (
                <Ghost
                  onClick={() => {
                    resetLayout();
                    notice("Layout reset.");
                  }}
                >
                  Reset
                </Ghost>
              )}
            </div>
          </Row>
          <Row label="Language" value="English" />
        </Card>
      )}

      {tab === "appearance" && (
        <>
          <Card className="mb-5">
            <Row
              label="PALM Market Mode"
              value="Trading-desk theme and a Markets board. Opening Markets calls public quote and icon hosts, which see this visitor’s IP. Quotes are not advice."
            >
              <Toggle on={marketOn} onClick={() => onMarket?.(!marketOn)} />
            </Row>
          </Card>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <input
                value={look}
                onChange={(event) => setLook(event.target.value)}
                placeholder={`Search ${THEMES.length} themes and ${WALLPAPERS.length - 1} wallpapers`}
                className="h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 pr-9 text-[14px] outline-none placeholder:text-[var(--faint)]"
              />
              {look && (
                <button
                  type="button"
                  onClick={() => setLook("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--faint)] hover:bg-[var(--hover)]"
                >
                  ×
                </button>
              )}
            </div>
            {["all", "dark", "light"].map((id) => (
              <Ghost key={id} active={scheme === id} onClick={() => setScheme(id)}>
                {id === "all" ? "All" : id === "dark" ? "Dark" : "Light"}
              </Ghost>
            ))}
          </div>
          <Section title={`Theme · ${themeList.length}`}>
            <Card className="p-3.5">
              {themeList.length === 0 && <div className="py-6 text-center text-[12.5px] text-[var(--faint)]">No theme matches that search.</div>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {themePaged.slice.map((item) => {
                  const selected = item.id === theme.id;
                  const backdrop = item.wallpaperId ? WALLPAPERS.find((wall) => wall.id === item.wallpaperId) : null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onTheme(item.id);
                        notice(item.name + " theme.");
                      }}
                      className={`rounded-[12px] border p-2.5 text-left ${
                        selected ? "border-[var(--accent)] bg-[var(--panel)]" : "border-[var(--stroke)] hover:bg-[var(--hover)]"
                      }`}
                    >
                      <div
                        className="mb-2.5 h-[52px] overflow-hidden rounded-lg border border-[var(--stroke-soft)] bg-cover bg-center"
                        style={{
                          background: item.vars["--shell"],
                          backgroundImage: backdrop?.src ? `url('${backdrop.src}')` : undefined,
                        }}
                      >
                        <div className="flex h-full" style={backdrop ? { opacity: 0.78 } : undefined}>
                          <span className="w-8" style={{ background: item.vars["--sidebar"] }} />
                          <span className="flex flex-1 flex-col">
                            <span className="h-3" style={{ background: item.vars["--top"] }} />
                            <span className="m-1.5 flex-1 rounded-sm" style={{ background: item.vars["--panel"] }} />
                          </span>
                        </div>
                      </div>
                      <div className="text-[12.5px]">{item.name}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--muted)]">{item.description}</div>
                    </button>
                  );
                })}
              </div>
              <Pager paged={themePaged} label="themes" />
            </Card>
          </Section>
          <Section title="Typography">
            <Card>
              {FONTS.map((item) => (
                <Row key={item.id} label={item.label} value={item.detail}>
                  <Ghost
                    active={fontId === item.id}
                    onClick={() => {
                      setFontId(item.id);
                      notice(item.label + " face.");
                    }}
                  >
                    {fontId === item.id ? "Active" : "Use"}
                  </Ghost>
                </Row>
              ))}
            </Card>
          </Section>
          <Section title={`Wallpaper · ${wallList.length}`}>
            {wallList.length === 0 && <div className="py-6 text-center text-[12.5px] text-[var(--faint)]">No wallpaper matches that search.</div>}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {wallPaged.slice.map((item) => {
                const selected = item.id === wallpaperId;
                const preview = item.thumb || item.src;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onWallpaper(item.id);
                      notice(item.id === "none" ? "Wallpaper off." : item.name + " wallpaper.");
                    }}
                    className={`overflow-hidden rounded-xl border text-left ${
                      selected ? "border-[var(--accent)]" : "border-[var(--stroke)] hover:bg-[var(--hover)]"
                    }`}
                  >
                    <div
                      className="relative h-20 bg-[var(--panel)] bg-cover bg-center"
                      style={preview ? { backgroundImage: `url('${preview}')` } : undefined}
                    >
                      {item.uhd && (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[9.5px] tracking-wide text-white">4K</span>
                      )}
                    </div>
                    <div className="px-3 py-2">
                      <div className="truncate text-[12.5px]">{item.name}</div>
                      {item.detail && <div className="mt-0.5 truncate text-[10.5px] text-[var(--muted)]">{item.detail}</div>}
                    </div>
                  </button>
                );
              })}
            </div>
            <Pager paged={wallPaged} label="wallpapers" />
          </Section>
        </>
      )}

      {tab === "models" && (
        <Card>
          {isConnected ? (
            <>
              <Row label="Hamrin 1.0" value="An enhanced open-source model by $PALM (palmaierc.com).">
                <Ghost active={model !== LOCAL_QWEN_ID} onClick={() => setModel("glm-5.2:cloud")}>
                  {model !== LOCAL_QWEN_ID ? "Active" : "Use"}
                </Ghost>
              </Row>
              {abe ? (
                <>
                  <Row
                    label="Qwen 3.6 abliterated"
                    value={
                      localHealth?.ok
                        ? localHealth.loaded
                          ? "Local server is running and the model is loaded on this PC."
                          : "Local server is running. Load the model in the Root local Qwen window."
                        : "Start local-qwen/start.cmd on this PC, then paste the pairing token."
                    }
                  >
                    <Ghost
                      active={model === LOCAL_QWEN_ID}
                      onClick={() => {
                        setModel(LOCAL_QWEN_ID);
                        notice("Qwen 3.6 on this PC is selected.");
                      }}
                    >
                      {model === LOCAL_QWEN_ID ? "Active" : "Use"}
                    </Ghost>
                  </Row>
                  <div className="space-y-3 px-4 py-3">
                    <Field
                      label="Local pairing token"
                      value={localToken}
                      onChange={setLocalToken}
                      placeholder="Paste the token from the local Qwen window"
                      type="password"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Primary
                        onClick={() => {
                          writeLocalQwenToken(localToken);
                          notice(localToken.trim() ? "Local token saved on this browser." : "Local token cleared.");
                        }}
                      >
                        Save token
                      </Primary>
                      <Ghost
                        onClick={() => {
                          probeLocalQwen().then((health) => {
                            setLocalHealth(health);
                            notice(health?.ok ? "Local Qwen server answered." : "Local Qwen server is not running.");
                          });
                        }}
                      >
                        Check local server
                      </Ghost>
                    </div>
                    <p className="text-[12px] leading-5 text-[var(--muted)]">
                      Only this Abe wallet can switch to the local model. The bridge listens on 127.0.0.1 and talks to Ollama on this PC.
                    </p>
                  </div>
                </>
              ) : (
                <Row label="Other models" value="This harness stays on Hamrin 1.0 for this wallet." />
              )}
            </>
          ) : (
            <Row label="Models" value="Log in to use Hamrin 1.0">
              <Primary onClick={() => openLogin()}>Log in</Primary>
            </Row>
          )}
        </Card>
      )}

      {tab === "subscriptions" && (
        <Card>
          <Row label="Claude" value={flags.subClaude ? "Linked on this browser" : "Not linked"}>
            <Ghost onClick={() => { toggle("subClaude"); notice(flags.subClaude ? "Claude unlinked." : "Claude linked."); }}>
              {flags.subClaude ? "Unlink" : "Link"}
            </Ghost>
          </Row>
          <p className="px-4 pb-3 text-[12px] leading-5 text-[var(--muted)]">
            Uses the Claude Code login already on this PC. Linking here remembers the choice for this browser. The desktop harness still reads ~/.claude/.credentials.json.
          </p>
          <Row label="OpenAI (ChatGPT / Codex)" value={flags.subOpenAi ? "Linked on this browser" : "Not linked"}>
            <Ghost onClick={() => { toggle("subOpenAi"); notice(flags.subOpenAi ? "OpenAI unlinked." : "OpenAI linked."); }}>
              {flags.subOpenAi ? "Unlink" : "Link"}
            </Ghost>
          </Row>
          <p className="px-4 pb-3 text-[12px] leading-5 text-[var(--muted)]">Browser device login at auth.openai.com/codex/device. Finish that on the machine that runs the desktop harness.</p>
          <Row label="Grok (SuperGrok / X Premium+)" value={flags.subGrok ? "Linked on this browser" : "Not linked"}>
            <Ghost onClick={() => { toggle("subGrok"); notice(flags.subGrok ? "Grok unlinked." : "Grok linked."); }}>
              {flags.subGrok ? "Unlink" : "Link"}
            </Ghost>
          </Row>
          <p className="px-4 pb-3 text-[12px] leading-5 text-[var(--muted)]">Browser device login at auth.x.ai.</p>
        </Card>
      )}

      {tab === "imagegen" && (
        <>
          <Card>
            <Row label="ImageGen" value={flags.imageCheckpoint + " · " + (flags.imagegen ? "enabled" : "off")}>
              <Toggle on={flags.imagegen} onClick={() => toggle("imagegen")} />
            </Row>
            <Row label="Always expose image tools" value="generate_image on every turn">
              <Toggle on={flags.imageAlways} onClick={() => toggle("imageAlways")} />
            </Row>
          </Card>
          <Card className="mt-3 space-y-3 p-4">
            <Field label="API URL" value={flags.imageUrl} onChange={(value) => setPrefs({ imageUrl: value })} />
            <Field label="Checkpoint" value={flags.imageCheckpoint} onChange={(value) => setPrefs({ imageCheckpoint: value })} />
            <Field label="Size" value={flags.imageSize} onChange={(value) => setPrefs({ imageSize: value })} />
            <p className="text-[12px] leading-5 text-[var(--muted)]">
              Comfy runs on the desktop harness at that URL. This page stores the preference. Other checkpoints are not supported.
            </p>
            <Field label="Queue a prompt" value={imagePrompt} onChange={setImagePrompt} placeholder="A quiet alpine lake at dusk" />
            <Primary
              onClick={() => {
                const text = imagePrompt.trim();
                if (!text) {
                  notice("Write a prompt first.");
                  return;
                }
                onPrompt?.("Generate an image with " + flags.imageCheckpoint + " at " + flags.imageSize + ": " + text);
                notice("Prompt is in the composer.");
              }}
            >
              Send to Agent
            </Primary>
          </Card>
        </>
      )}

      {tab === "video" && (
        <>
          <Card>
            <Row label="Root Video" value="HTML compositions rendered to MP4 in Agent chat">
              <Toggle on={flags.video} onClick={() => toggle("video")} />
            </Row>
            <Row label="Runtime" value="Renders on the desktop harness" />
          </Card>
          <div className="mt-3 grid gap-3 lg:grid-cols-[220px_1fr]">
            <Card className="p-2">
              {videos.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setVideoId(item.id)}
                  className={`w-full rounded-lg px-2 py-2 text-left text-[13px] ${item.id === videoId ? "bg-[var(--sidebar-sel)]" : "hover:bg-[var(--hover)]"}`}
                >
                  {item.name}
                </button>
              ))}
              <div className="px-1 py-2">
                <Ghost
                  onClick={() => {
                    const id = "vid-" + Date.now();
                    upsertVideo({ id, name: "Untitled", html: "<section class=\"stage\"><h1>Untitled</h1></section>\n" });
                    setVideoId(id);
                  }}
                >
                  New
                </Ghost>
              </div>
            </Card>
            <VideoEditor id={videoId} videos={videos} upsertVideo={upsertVideo} deleteVideo={deleteVideo} onPrompt={onPrompt} notice={notice} />
          </div>
        </>
      )}

      {tab === "privacy" && (
        <>
          <Card>
            <Row label="Privacy Composer" value="Scan prompts before send">
              <Toggle on={flags.privacy} onClick={() => toggle("privacy")} />
            </Row>
            <Row label="Share traces" value={flags.telemetry ? "IP lookup on the Telemetry check" : "IP lookup off"}>
              <Toggle on={flags.telemetry} onClick={() => toggle("telemetry")} />
            </Row>
          </Card>
          <DataPrivacyPanel notice={notice} />
        </>
      )}

      {tab === "network" && (
        <Card>
          <Row label="Transport" value="HTTPS" />
          <Row label="Project name in header" value="Shown" />
          <Row label="Outbound" value="Only when you ship or call Ops" />
        </Card>
      )}

      {tab === "advanced" && (
        <>
          <Section title="API">
            <Card>
              <Row label="API base" value="https://api.useroot.sh" />
            </Card>
          </Section>
          <Section title="MCP servers">
            <Card>
              <Row label="filesystem" value="Connected" />
              <Row label="github" value="Connected" />
              <Row label="browser" value="Off">
                <Ghost onClick={() => notice("Browser MCP enabled.")}>Enable</Ghost>
              </Row>
            </Card>
          </Section>
          <Card>
            <Row label="Reset appearance" value="Theme, wallpaper, and font">
              <Ghost
                onClick={() => {
                  localStorage.removeItem("root-web-theme");
                  localStorage.removeItem("root-web-wallpaper");
                  localStorage.removeItem("root-web-font");
                  onTheme("default");
                  onWallpaper("none");
                  setFontId("palm");
                  notice("Appearance reset.");
                }}
              >
                Reset
              </Ghost>
            </Row>
          </Card>
        </>
      )}

      {tab === "debug" && (
        <>
          <Section title="Show people">
            <Card>
              <Row label="First-run card" value="The tutorial invite that new visitors see">
                <Ghost onClick={() => onDemo?.("guide")}>Show</Ghost>
              </Row>
              <Row label="Guided tutorial" value="Wallet, Hub repo, first prompt, first commit">
                <Ghost onClick={() => onDemo?.("tour")}>Show</Ghost>
              </Row>
              <Row label="Getting started" value="Skills, projects, GitHub setup">
                <Ghost onClick={() => onDemo?.("getting-started")}>Show</Ghost>
              </Row>
              <Row label="Unlock overlay" value="The wallet gate">
                <Ghost onClick={() => onDemo?.("unlock")}>Show</Ghost>
              </Row>
            </Card>
          </Section>
          <Section title="Episodes">
            <Card>
              <Row label="Episode 1 · Ops" value="ops.palmaierc.com walkthrough">
                <Ghost onClick={() => onDemo?.("episode:ops-1")}>Show</Ghost>
              </Row>
              <Row label="Episode 2 · DeFi" value="Whiteboard class">
                <Ghost onClick={() => onDemo?.("episode:defi-2")}>Show</Ghost>
              </Row>
              <Row label="Episode 3 · Workflows" value="Whiteboard class">
                <Ghost onClick={() => onDemo?.("episode:workflows-3")}>Show</Ghost>
              </Row>
              <Row label="Episode 4 · Privacy" value="Whiteboard class">
                <Ghost onClick={() => onDemo?.("episode:privacy-4")}>Show</Ghost>
              </Row>
              <Row label="Episode 5 · Revenue" value="Whiteboard class">
                <Ghost onClick={() => onDemo?.("episode:revenue-5")}>Show</Ghost>
              </Row>
              <Row label="Episode 6 · Workspace" value="Whiteboard class">
                <Ghost onClick={() => onDemo?.("episode:workspace-6")}>Show</Ghost>
              </Row>
            </Card>
          </Section>
        </>
      )}
    </Page>
  );
}

function VideoEditor({ id, videos, upsertVideo, deleteVideo, onPrompt, notice }) {
  const video = videos.find((item) => item.id === id) || videos[0];
  const [html, setHtml] = useState(video?.html || "");
  const [name, setName] = useState(video?.name || "");

  useEffect(() => {
    setHtml(video?.html || "");
    setName(video?.name || "");
  }, [video?.id]);

  if (!video) return <Card className="px-4 py-3 text-[13px] text-[var(--muted)]">No compositions yet.</Card>;

  return (
    <Card className="space-y-3 p-4">
      <Field label="Name" value={name} onChange={setName} />
      <textarea
        value={html}
        onChange={(event) => setHtml(event.target.value)}
        rows={12}
        spellCheck={false}
        className="w-full resize-y rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 py-2 font-mono text-[12.5px] leading-5 outline-none"
      />
      <div className="flex flex-wrap gap-2">
        <Primary
          onClick={() => {
            upsertVideo({ ...video, name: name.trim() || video.name, html });
            notice("Composition saved.");
          }}
        >
          Save
        </Primary>
        <Ghost
          onClick={() => {
            onPrompt?.("Render the Root Video composition “" + (name.trim() || video.name) + "” to MP4.\n\n" + html);
            notice("Render request is in the composer.");
          }}
        >
          Ask Agent to render
        </Ghost>
        <Ghost
          onClick={() => {
            deleteVideo(video.id);
            notice("Composition removed.");
          }}
        >
          Delete
        </Ghost>
      </div>
    </Card>
  );
}
