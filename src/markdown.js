function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeHttpUrl(raw) {
  const value = String(raw || "").trim();
  if (!value || value.length > 2000) return "";
  if (/[\u0000-\u0020\u007f"'<>`\\]/.test(value)) return "";
  let url;
  try {
    url = new URL(value);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  if (url.username || url.password) return "";
  const href = url.href;
  if (/[\u0000-\u0020"'<>`\\]/.test(href)) return "";
  return href;
}

function formatEscaped(escaped) {
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function linkify(value) {
  const links = [];
  const marked = String(value)
    .replace(/\u0001/g, "")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (full, label, href) => {
      const safe = safeHttpUrl(href);
      if (!safe) return full;
      const slot = "\u0001" + links.length + "\u0001";
      links.push(
        '<a href="' +
          escapeHtml(safe) +
          '" target="_blank" rel="noopener noreferrer">' +
          formatEscaped(escapeHtml(label)) +
          "</a>",
      );
      return slot;
    });
  return formatEscaped(escapeHtml(marked)).replace(/\u0001(\d+)\u0001/g, (_, index) => links[Number(index)] || "");
}

function inline(value) {
  const parts = String(value).split("`");
  return parts
    .map((part, index) => (index % 2 === 1 ? "<code>" + escapeHtml(part) + "</code>" : linkify(part)))
    .join("");
}

function unwrapEscapedSource(source) {
  let value = String(source || "").trim();
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === "string") value = parsed;
    } catch {
      /* the quotes are part of the reply */
    }
  }
  const escaped = (value.match(/\\n/g) || []).length;
  const real = (value.match(/\n/g) || []).length;
  if (escaped < 4 || real >= escaped) return value;
  let out = value.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\\t/g, "  ");
  out = out.replace(/^\{\s*\n/, "").replace(/\n\s*\}\s*$/, "");
  if (/```/.test(out)) return out;
  const trimmed = out.trim();
  if (!/(?:^|\n)\s*(?:const |let |var |function |class |import |export |assert\.|describe\(|it\(|\/\/|\/\*)/.test(trimmed)) {
    return out;
  }
  return "```js\n" + trimmed + "\n```";
}

export function markdownHtml(source) {
  const text = unwrapEscapedSource(source).replace(/\r\n/g, "\n");
  const blocks = [];
  const parts = text.split(/```/);
  parts.forEach((part, index) => {
    if (index % 2 === 1) {
      const nl = part.indexOf("\n");
      const code = nl >= 0 ? part.slice(nl + 1) : part;
      blocks.push("<pre><code>" + escapeHtml(code.replace(/\n$/, "")) + "</code></pre>");
      return;
    }
    const lines = part.split("\n");
    let list = "";
    const flush = () => {
      if (!list) return;
      blocks.push(list.startsWith("<ol") ? list + "</ol>" : list + "</ul>");
      list = "";
    };
    for (const line of lines) {
      const heading = /^(#{1,3})\s+(.+)$/.exec(line);
      const bullet = /^[-*]\s+(.+)$/.exec(line);
      const numbered = /^\d+\.\s+(.+)$/.exec(line);
      const quote = /^>\s?(.+)$/.exec(line);
      if (heading) {
        flush();
        const level = heading[1].length;
        blocks.push("<h" + level + ">" + inline(heading[2]) + "</h" + level + ">");
      } else if (bullet) {
        if (!list.startsWith("<ul")) {
          flush();
          list = "<ul>";
        }
        list += "<li>" + inline(bullet[1]) + "</li>";
      } else if (numbered) {
        if (!list.startsWith("<ol")) {
          flush();
          list = "<ol>";
        }
        list += "<li>" + inline(numbered[1]) + "</li>";
      } else if (quote) {
        flush();
        blocks.push("<blockquote>" + inline(quote[1]) + "</blockquote>");
      } else if (!line.trim()) {
        flush();
      } else {
        flush();
        blocks.push("<p>" + inline(line) + "</p>");
      }
    }
    flush();
  });
  return blocks.join("");
}
