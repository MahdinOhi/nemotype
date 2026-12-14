
      "use strict";
      const $ = (s) => document.querySelector(s);
      const editor = $("#editor"),
        gutter = $("#gutter");
      const KEY = "nemotype-data-v2";
      const DEFAULTS = {
        theme: "default",
        mode: "light",
        size: "m",
        fs: 20,
        uiZoom: 100,
        lineWidth: 987,
        font: "mono",
        monoFont: "courier",
        cursor: "thin",
        sound: "off",
        ripples: "off",
        lines: false,
        focus: false,
        spellcheck: true,
        shortCount: false,
        icon: "flaticon",
      };
      let state, currentId, statusTimer, mode = "edit";

      /* ---------- data ---------- */
      const uid = () =>
        Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const now = () => Date.now();
      const tmp = document.createElement("div");
      function htmlToText(html) {
        tmp.innerHTML = html || "";
        return tmp.innerText || tmp.textContent || "";
      }
      function textToHtml(text) {
        return (text || "")
          .split("\n")
          .map((l) => (l ? "<div>" + esc(l) + "</div>" : "<div><br></div>"))
          .join("");
      }
      function titleOf(text) {
        const line = (text.split("\n").find((l) => l.trim()) || "").trim();
        return (
          line
            .replace(/^#{1,6}\s*/, "")
            .replace(/^[-*+]\s+(\[[ xX]\]\s*)?/, "")
            .slice(0, 48) || "Untitled"
        );
      }
      function freshDoc(html = "", title) {
        const t = now(),
          text = htmlToText(html);
        return {
          id: uid(),
          title: title || titleOf(text),
          html,
          text,
          created: t,
          updated: t,
        };
      }
      function load() {
        try {
          state = JSON.parse(localStorage.getItem(KEY));
        } catch (e) {}
        if (!state || !Array.isArray(state.docs)) {
          let old = null;
          try {
            old = JSON.parse(localStorage.getItem("nemotype-data-v1"));
          } catch (e) {}
          if (old && old.docs && old.docs.length)
            state = {
              docs: old.docs.map((d) =>
                freshDoc(markdownToHtml(d.text || ""), d.title),
              ),
              trash: [],
              settings: old.settings || {},
            };
          else state = { docs: [freshDoc()], trash: [], settings: {} };
        }
        state.trash = state.trash || [];
        state.settings = { ...DEFAULTS, ...state.settings };
        const THEMES = [
          "default",
          "rosepine",
          "grubbox",
          "dracula",
          "celestial",
          "palenight",
          "monokai",
        ];
        if (!THEMES.includes(state.settings.theme)) {
          if (state.settings.theme === "dark" || state.settings.theme === "night")
            state.settings.mode = "dark";
          state.settings.theme = "default";
        }
        if (state.settings.mode !== "dark") state.settings.mode = "light";
        if (!state.settings.fs)
          state.settings.fs = parseInt(SIZES[state.settings.size] || "20px", 10);
        state.docs.forEach((d) => {
          if (d.html == null) d.html = markdownToHtml(d.text || "");
          if (d.text == null) d.text = htmlToText(d.html);
        });
        currentId = state.docs[0] && state.docs[0].id;
      }
      function save() {
        try {
          localStorage.setItem(KEY, JSON.stringify(state));
        } catch (e) {
          status("storage full");
        }
      }
      const current = () =>
        state.docs.find((d) => d.id === currentId) || state.docs[0];
      function status(msg) {
        const el = $("#status");
        el.textContent = msg || "saved";
        el.style.opacity = 1;
        clearTimeout(statusTimer);
        statusTimer = setTimeout(() => (el.style.opacity = 0.7), 900);
      }

      /* ---------- markdown helpers (import/export + migration only) ---------- */
      function esc(s) {
        return s
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
      }
      function inlineMd(s) {
        let t = esc(s);
        t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
        t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
        t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
        t = t.replace(
          /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
          '<a href="$2">$1</a>',
        );
        return t;
      }
      function markdownToHtml(md) {
        const lines = (md || "").replace(/\r\n?/g, "\n").split("\n");
        const tokens = [];
        let out = [],
          i = 0,
          ln = 0;
        while (i < lines.length) {
          const line = lines[i];
          if (/^\s*$/.test(line)) {
            i++;
            continue;
          }
          if (/^```/.test(line.trim())) {
            const code = [];
            i++;
            while (i < lines.length && !/^```/.test(lines[i].trim())) {
              code.push(lines[i]);
              i++;
            }
            i++;
            tokens.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>");
            out.push("\u0000" + (tokens.length - 1) + "\u0000");
            continue;
          }
          const h = line.match(/^(#{1,6})\s+(.*)$/);
          if (h) {
            const lv = h[1].length;
            out.push("<h" + lv + ">" + inlineMd(h[2]) + "</h" + lv + ">");
            i++;
            continue;
          }
          const task = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/),
            ul = line.match(/^\s*[-*+]\s+(.*)$/),
            ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
          if (task || ul || ol) {
            const isTask = !!task,
              isOl = !!ol && !isTask;
            let items = [];
            while (i < lines.length) {
              const L = lines[i],
                t = L.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/),
                u = L.match(/^\s*[-*+]\s+(.*)$/),
                o = L.match(/^\s*\d+[.)]\s+(.*)$/);
              if (
                (isTask && t) ||
                (!isTask && !isOl && u && !t) ||
                (isOl && o)
              ) {
                if (isTask)
                  items.push(
                    '<li><input type="checkbox"' +
                      (t[1].toLowerCase() === "x" ? " checked" : "") +
                      "> " +
                      inlineMd(t[2]) +
                      "</li>",
                  );
                else items.push("<li>" + inlineMd((isOl ? o : u)[1]) + "</li>");
                i++;
              } else break;
            }
            out.push(
              (isOl ? "<ol>" : "<ul>") +
                items.join("") +
                (isOl ? "</ol>" : "</ul>"),
            );
            continue;
          }
          if (/^\s*>\s?/.test(line)) {
            const q = [];
            while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
              q.push(lines[i].replace(/^\s*>\s?/, ""));
              i++;
            }
            out.push(
              "<blockquote>" + q.map(inlineMd).join("<br>") + "</blockquote>",
            );
            continue;
          }
          out.push("<div>" + inlineMd(line) + "</div>");
          i++;
          ln++;
        }
        return out
          .join("\n")
          .replace(/\u0000(\d+)\u0000/g, (_, n) => tokens[+n]);
      }
      function htmlToMarkdown(html) {
        tmp.innerHTML = html || "";
        function walk(node) {
          if (node.nodeType === 3) return node.textContent;
          if (node.nodeType !== 1) return "";
          const tag = node.tagName.toLowerCase(),
            inner = [...node.childNodes].map(walk).join("");
          if (tag === "br") return "\n";
          if (/^h[1-6]$/.test(tag))
            return "\n" + "#".repeat(+tag[1]) + " " + inner.trim() + "\n";
          if (tag === "strong" || tag === "b") return "**" + inner + "**";
          if (tag === "em" || tag === "i") return "*" + inner + "*";
          if (tag === "code")
            return node.parentElement && node.parentElement.tagName === "PRE"
              ? inner
              : "`" + inner + "`";
          if (tag === "pre") return "\n```\n" + inner.trim() + "\n```\n";
          if (tag === "blockquote")
            return (
              "\n" +
              inner
                .trim()
                .split("\n")
                .map((l) => "> " + l)
                .join("\n") +
              "\n"
            );
          if (tag === "a")
            return "[" + inner + "](" + (node.getAttribute("href") || "") + ")";
          if (tag === "hr") return "\n---\n";
          if (tag === "li")
            return (
              (node.parentElement && node.parentElement.tagName === "OL"
                ? "1. "
                : "- ") +
              inner.trim() +
              "\n"
            );
          if (tag === "div" || tag === "p") {
            if (node.classList.contains("todo")) {
              const c = node.querySelector("input");
              return (
                "- [" +
                (c && c.checked ? "x" : " ") +
                "] " +
                inner.trim() +
                "\n"
              );
            }
            if (node.classList.contains("callout"))
              return "\n> " + inner.trim() + "\n";
            return inner + "\n";
          }
          return inner;
        }
        return (
          walk(tmp)
            .replace(/\n{3,}/g, "\n\n")
            .trim() + "\n"
        );
      }

      /* ---------- syntax highlighting for code blocks ---------- */
      const CODE_KEYWORDS =
        /^(const|let|var|function|return|if|else|for|while|class|def|import|from|export|new|this|null|true|false|None|True|False|int|str|float|void|public|private|async|await|try|catch|switch|case|break|continue|in|of|do|sizeof|struct|typedef)$/;
      const CODE_TOKEN =
        /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g;
      function highlightCode() {
        const sel = window.getSelection();
        editor.querySelectorAll("pre code").forEach((code) => {
          if (sel && sel.rangeCount && code.contains(sel.anchorNode)) return;
          const text = (code.innerText || code.textContent || "").replace(/\u00a0/g, " ");
          CODE_TOKEN.lastIndex = 0;
          let out = "", last = 0, m;
          while ((m = CODE_TOKEN.exec(text))) {
            out += esc(text.slice(last, m.index));
            const tok = m[0];
            let cls = "";
            if (/^(\/\/|\/\*|#)/.test(tok)) cls = "tk-com";
            else if (/^["'`]/.test(tok)) cls = "tk-str";
            else if (/^\d/.test(tok)) cls = "tk-num";
            else if (CODE_KEYWORDS.test(tok)) cls = "tk-kw";
            else if (text[m.index + tok.length] === "(") cls = "tk-fn";
            out += cls ? '<span class="' + cls + '">' + esc(tok) + "</span>" : esc(tok);
            last = m.index + tok.length;
          }
          out += esc(text.slice(last));
          code.innerHTML = out;
        });
      }

      /* ---------- rendering ---------- */
      function lineNumbers(text) {
        gutter.textContent = Array.from(
          { length: text.split("\n").length },
          (_, i) => i + 1,
        ).join("\n");
      }
      function updateCount() {
        const selection = window.getSelection().toString();
        const use = selection.length ? selection : htmlToText(editor.innerHTML);
        const words = use.trim() ? use.trim().split(/\s+/).length : 0;
        $("#countBtn").textContent = state.settings.shortCount
          ? words + "w · " + use.length + "c"
          : words +
            " word" +
            (words === 1 ? "" : "s") +
            " · " +
            use.length +
            " chars";
      }
      function render() {
        const d = current();
        editor.innerHTML = d ? d.html || "" : "";
        highlightCode();
        lineNumbers(htmlToText(editor.innerHTML));
        updateCount();
        document.body.classList.toggle(
          "empty",
          htmlToText(editor.innerHTML).length === 0,
        );
      }

      /* ---------- settings ---------- */
      const FONTS = {
        mono: () =>
          state.settings.monoFont === "vt323"
            ? "'VT323','Courier Prime',monospace"
            : "'Courier Prime','ui-monospace',monospace",
        sans: "'Roboto Slab',Georgia,serif",
        serif: "'Roboto Slab',Georgia,serif",
      };
      const SIZES = { s: "17px", m: "20px", l: "25px" };
      /* Flaticon: filled 8-arm asterisk. Heroicons: outline asterisk with rounded strokes. */
      function iconSvg(kind) {
        if (kind === "hero")
          return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93 4.93 19.07"/></svg>';
        return '<svg viewBox="0 0 512 512" fill="currentColor"><g><rect x="216" y="16" width="80" height="480"/><rect x="16" y="216" width="480" height="80"/><rect x="216" y="16" width="80" height="480" transform="rotate(45 256 256)"/><rect x="216" y="16" width="80" height="480" transform="rotate(135 256 256)"/></g></svg>';
      }
      function isDarkTheme() {
        return state.settings.mode === "dark";
      }
      function tintFavicon() {
        const color = isDarkTheme() ? "#ffffff" : "#000000",
          img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          ctx.globalCompositeOperation = "source-in";
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, c.width, c.height);
          $("#favicon").href = c.toDataURL("image/png");
        };
        img.src = "shape.png";
      }
      function applyIcon() {
        const kind = state.settings.icon,
          color = isDarkTheme() ? "#ffffff" : "#000000";
        $("#brandIcon").innerHTML = iconSvg(kind);
        if (kind === "flaticon") tintFavicon();
        else
          $("#favicon").href =
            "data:image/svg+xml," +
            encodeURIComponent(iconSvg(kind).replace(/currentColor/g, color));
      }
      function themeSvg(dark) {
        return dark
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z"/></svg>';
      }
      function updateThemeToggle() {
        const dark = isDarkTheme(),
          btn = $("#themeToggle");
        btn.innerHTML = themeSvg(dark);
        btn.title = dark ? "Switch to light" : "Switch to dark";
        btn.setAttribute("aria-label", btn.title);
      }
      function toggleTheme() {
        setSetting("mode", isDarkTheme() ? "light" : "dark");
      }
      function cycleTheme() {
        const themes = [
          "default",
          "rosepine",
          "grubbox",
          "dracula",
          "celestial",
          "palenight",
          "monokai",
        ];
        const next = themes[(themes.indexOf(state.settings.theme) + 1) % themes.length];
        setSetting("theme", next);
      }
      function undo() {
        editor.focus();
        document.execCommand("undo");
        editor.dispatchEvent(new Event("input"));
      }
      function redo() {
        editor.focus();
        document.execCommand("redo");
        editor.dispatchEvent(new Event("input"));
      }
      function modeSvg(edit) {
        return edit
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z"/><path d="m14.5 6.5 3 3"/></svg>';
      }
      function updateModeToggle() {
        const btn = $("#modeToggle");
        btn.innerHTML = modeSvg(mode === "edit");
        btn.title = mode === "edit" ? "Switch to reader mode" : "Switch to edit mode";
        btn.setAttribute("aria-label", btn.title);
      }
      function setMode(m) {
        mode = m;
        document.body.classList.toggle("reader", m === "reader");
        editor.contentEditable = m === "edit" ? "true" : "false";
        $("#slash").classList.remove("on");
        slashActive = false;
        updateModeToggle();
        if (m === "edit") editor.focus();
        else editor.blur();
      }
      function toggleMode() {
        setMode(mode === "edit" ? "reader" : "edit");
      }
      function resizeFont(delta) {
        const fs = Math.max(6, Math.min(128, state.settings.fs + delta));
        if (fs !== state.settings.fs) setSetting("fs", fs);
      }
      function zoomUI(delta) {
        const z = Math.max(50, Math.min(200, state.settings.uiZoom + delta));
        if (z !== state.settings.uiZoom) setSetting("uiZoom", z);
      }
      function resizeLineWidth(delta) {
        const base = state.settings.lineWidth || editor.clientWidth;
        const max = editor.parentElement.clientWidth;
        const lw = Math.max(320, Math.min(max, base + delta));
        if (lw !== state.settings.lineWidth) setSetting("lineWidth", lw);
      }
      function setSize(label) {
        state.settings.size = label;
        state.settings.fs = parseInt(SIZES[label], 10);
        save();
        applySettings();
        status("size: " + label);
      }
      function applySettings() {
        const s = state.settings;
        document.body.dataset.theme = s.theme;
        document.body.dataset.mode = s.mode;
        const font = FONTS[s.font] || FONTS.mono;
        document.documentElement.style.setProperty(
          "--font",
          typeof font === "function" ? font() : font,
        );
        document.documentElement.style.setProperty("--fs", s.fs + "px");
        document.documentElement.style.zoom = (s.uiZoom || 100) / 100;
        document.documentElement.style.setProperty(
          "--lw",
          s.lineWidth ? s.lineWidth + "px" : "100%",
        );
        document.documentElement.style.setProperty(
          "--lwpad",
          s.lineWidth ? "20px" : "10vw",
        );
        document.body.classList.toggle("ripples", s.ripples === "on");
        document.body.classList.toggle("blockcaret", s.cursor === "block");
        gutter.classList.toggle("off", !s.lines);
        editor.spellcheck = !!s.spellcheck;
        editor.style.opacity = s.focus ? ".6" : "1";
        applyIcon();
        updateThemeToggle();
      }
      function setSetting(k, v) {
        state.settings[k] = v;
        save();
        applySettings();
        status(k + ": " + v);
      }
      function cycle(k, opts) {
        const i = opts.indexOf(state.settings[k]);
        setSetting(k, opts[(i + 1) % opts.length]);
      }
      const mc = (k, opts) => {
        cycle(k, opts);
        menuDialog();
      };

      /* ---------- editing via execCommand ---------- */
      function exec(cmd, val) {
        editor.focus();
        document.execCommand(cmd, false, val);
        editor.dispatchEvent(new Event("input"));
      }
      function block() {
        const s = window.getSelection();
        if (!s || !s.rangeCount) return null;
        let n = s.anchorNode;
        if (n && n.nodeType === 3) n = n.parentNode;
        return n
          ? n.closest("h1,h2,h3,h4,h5,h6,p,div,li,blockquote,pre,td") || editor
          : null;
      }
      function fmt(kind) {
        if (kind === "bold" || kind === "italic") return exec(kind);
        if (
          kind === "h1" ||
          kind === "h2" ||
          kind === "h3" ||
          kind === "h4" ||
          kind === "h5" ||
          kind === "h6" ||
          kind === "p" ||
          kind === "blockquote"
        )
          return exec("formatBlock", kind);
        if (kind === "ul") return exec("insertUnorderedList");
        if (kind === "ol") return exec("insertOrderedList");
        if (kind === "code") {
          const sel = window.getSelection().toString();
          return exec("insertHTML", "<code>" + esc(sel || "code") + "</code>");
        }
        if (kind === "link") {
          const url = prompt("Link address:");
          if (url) exec("createLink", url);
          return;
        }
        if (kind === "todo")
          return exec(
            "insertHTML",
            '<div class="todo"><input type="checkbox"> </div>',
          );
      }
      function toggleTask() {
        const b = block();
        if (!b) return;
        if (b.classList.contains("todo")) {
          const c = b.querySelector("input");
          if (c) c.remove();
          b.classList.remove("todo");
        } else {
          b.classList.add("todo");
          b.insertAdjacentHTML("afterbegin", '<input type="checkbox"> ');
        }
        editor.dispatchEvent(new Event("input"));
      }
      function tickTask() {
        const b = block();
        if (!b) return;
        const c = b.querySelector("input[type=checkbox]");
        if (c) {
          c.checked = !c.checked;
          editor.dispatchEvent(new Event("input"));
        }
      }
      function indent(outdent) {
        const b = block();
        if (!b) return;
        if (b.closest("ul,ol")) {
          exec(outdent ? "outdent" : "indent");
          return;
        }
        if (outdent) b.innerHTML = b.innerHTML.replace(/^(&nbsp;| {1,4})/, "");
        else b.insertAdjacentHTML("afterbegin", "&nbsp;&nbsp;&nbsp;&nbsp;");
        editor.dispatchEvent(new Event("input"));
      }
      function moveLine(dir) {
        const b = block();
        if (!b || b === editor) return;
        const sib = dir < 0 ? b.previousElementSibling : b.nextElementSibling;
        if (!sib) return;
        if (dir < 0) sib.before(b);
        else sib.after(b);
        editor.dispatchEvent(new Event("input"));
      }
      function tidy(text) {
        const lines = text.replace(/\r\n?/g, "\n").split("\n"),
          out = [];
        for (let line of lines) {
          line = line.replace(/\t/g, "    ").replace(/[ ]+$/, "");
          if (!line.trim()) {
            if (out.length && out[out.length - 1] !== "") out.push("");
            continue;
          }
          const special = /^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|```|\|)/.test(
            line,
          );
          if (
            out.length &&
            !special &&
            out[out.length - 1] !== "" &&
            !/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|```|\|)/.test(
              out[out.length - 1],
            )
          )
            out[out.length - 1] += " " + line.trim();
          else out.push(line.trim());
        }
        return out.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
      }
      function doTidy() {
        const sel = window.getSelection().toString();
        if (sel) {
          const fixed = tidy(sel);
          document.execCommand("insertText", false, fixed);
        } else {
          editor.innerHTML = textToHtml(tidy(htmlToText(editor.innerHTML)));
        }
        editor.dispatchEvent(new Event("input"));
        status("tidied");
      }

      /* ---------- docs ---------- */
      function newDoc() {
        const d = freshDoc();
        state.docs.unshift(d);
        currentId = d.id;
        save();
        render();
        closeModal();
        status("new document");
      }
      function selectDoc(id) {
        currentId = id;
        save();
        render();
        closeModal();
      }
      function duplicateDoc(id) {
        const d = state.docs.find((x) => x.id === id);
        if (!d) return;
        const c = freshDoc(d.html, d.title + " copy");
        state.docs.unshift(c);
        currentId = c.id;
        save();
        renderDocList();
        status("duplicated");
      }
      function trashDoc(id) {
        if (state.docs.length <= 1) {
          status("keep at least one document");
          return;
        }
        const i = state.docs.findIndex((x) => x.id === id),
          [d] = state.docs.splice(i, 1);
        d.trashed = now();
        state.trash.unshift(d);
        if (currentId === id) currentId = state.docs[0].id;
        save();
        render();
        renderDocList();
      }
      function restoreDoc(id) {
        const i = state.trash.findIndex((x) => x.id === id);
        if (i < 0) return;
        const [d] = state.trash.splice(i, 1);
        delete d.trashed;
        state.docs.unshift(d);
        currentId = d.id;
        save();
        render();
        renderDocList();
      }
      function killDoc(id) {
        state.trash = state.trash.filter((x) => x.id !== id);
        save();
        renderDocList();
      }
      function emptyTrash() {
        if (confirm("Empty the trash permanently?")) {
          state.trash = [];
          save();
          renderDocList();
        }
      }
      function todayDoc() {
        const key = new Date().toISOString().slice(0, 10);
        let d = state.docs.find((x) => x.title === key || x.title === "today");
        if (!d) {
          d = freshDoc("", key);
          state.docs.unshift(d);
        }
        currentId = d.id;
        save();
        render();
        closeModal();
      }

      /* ---------- files & backup ---------- */
      function download(name, data, mime) {
        const blob =
          data instanceof Blob
            ? data
            : new Blob([data], { type: mime || "text/plain;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        status("downloaded " + name);
      }
      function safeName(s) {
        return (s || "untitled").replace(/[\\/:*?"<>|]/g, "_").slice(0, 60);
      }
      function exportCurrent(ext, mime) {
        const d = current();
        const data = ext === "md" ? htmlToMarkdown(d.html) : d.text;
        download(safeName(d.title) + "." + ext, data, mime);
      }
      function exportAllJson() {
        download(
          "nemotype-backup-" + new Date().toISOString().slice(0, 10) + ".json",
          JSON.stringify(
            {
              app: "nemotype",
              version: 2,
              exportedAt: new Date().toISOString(),
              docs: state.docs,
              trash: state.trash,
              settings: state.settings,
            },
            null,
            2,
          ),
          "application/json",
        );
      }
      function crcTable() {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
          let c = n;
          for (let k = 0; k < 8; k++)
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
          t[n] = c >>> 0;
        }
        return t;
      }
      const CRC = crcTable();
      function crc32(buf) {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++)
          c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
      }
      function buildZip(files) {
        const enc = new TextEncoder(),
          parts = [],
          central = [];
        let offset = 0;
        const u16 = (n) => [n & 255, (n >> 8) & 255],
          u32 = (n) => [
            n & 255,
            (n >> 8) & 255,
            (n >> 16) & 255,
            (n >>> 24) & 255,
          ];
        const d = new Date(),
          dt =
            (d.getHours() << 11) |
            (d.getMinutes() << 5) |
            (d.getSeconds() >> 1),
          da =
            ((d.getFullYear() - 1980) << 9) |
            ((d.getMonth() + 1) << 5) |
            d.getDate();
        files.forEach((f) => {
          const name = enc.encode(f.name),
            data = enc.encode(f.data),
            crc = crc32(data);
          const local = [
            ...u32(0x04034b50),
            ...u16(20),
            ...u16(0),
            ...u16(0),
            ...u16(dt),
            ...u16(da),
            ...u32(crc),
            ...u32(data.length),
            ...u32(data.length),
            ...u16(name.length),
            ...u16(0),
            ...name,
          ];
          parts.push(new Uint8Array(local), data);
          central.push([
            ...u32(0x02014b50),
            ...u16(20),
            ...u16(20),
            ...u16(0),
            ...u16(0),
            ...u16(dt),
            ...u16(da),
            ...u32(crc),
            ...u32(data.length),
            ...u32(data.length),
            ...u16(name.length),
            ...u16(0),
            ...u16(0),
            ...u16(0),
            ...u16(0),
            ...u32(0),
            ...u32(offset),
            ...name,
          ]);
          offset += local.length + data.length;
        });
        const cd = central.reduce((n, a) => n + a.length, 0);
        const end = [
          ...u32(0x06054b50),
          ...u16(0),
          ...u16(0),
          ...u16(files.length),
          ...u16(files.length),
          ...u32(cd),
          ...u32(offset),
          ...u16(0),
        ];
        return new Blob(
          [
            ...parts,
            ...central.map((a) => new Uint8Array(a)),
            new Uint8Array(end),
          ],
          { type: "application/zip" },
        );
      }
      function exportAllMdZip() {
        const seen = {},
          files = state.docs.map((d) => {
            let n = safeName(d.title);
            if (seen[n]) n += "-" + seen[n]++;
            else seen[n] = 1;
            return { name: n + ".md", data: htmlToMarkdown(d.html) };
          });
        download(
          "nemotype-md-" + new Date().toISOString().slice(0, 10) + ".zip",
          buildZip(files),
          "application/zip",
        );
      }
      function readText(file) {
        return new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = rej;
          r.readAsText(file);
        });
      }
      async function importFile(file) {
        const text = await readText(file);
        if (/\.json$/i.test(file.name)) {
          importBackup(text);
          return;
        }
        const html = /\.md$/i.test(file.name)
          ? markdownToHtml(text)
          : textToHtml(text);
        const d = freshDoc(
          html,
          file.name.replace(/\.(txt|md|markdown)$/i, ""),
        );
        state.docs.unshift(d);
        currentId = d.id;
        save();
        render();
        status("imported " + file.name);
      }
      function importBackup(text) {
        let data;
        try {
          data = JSON.parse(text);
        } catch (e) {
          status("invalid backup");
          return;
        }
        if (!data || !Array.isArray(data.docs)) {
          status("not a backup");
          return;
        }
        if (
          !confirm("Add " + data.docs.length + " documents from this backup?")
        )
          return;
        data.docs.forEach((d) => {
          d.id = uid();
          if (d.html == null) d.html = markdownToHtml(d.text || "");
          if (d.text == null) d.text = htmlToText(d.html);
          state.docs.push(d);
        });
        if (data.settings)
          state.settings = { ...state.settings, ...data.settings };
        save();
        applySettings();
        render();
        status("backup imported");
      }

      /* ---------- share ---------- */
      const toB64 = (s) => btoa(unescape(encodeURIComponent(s)));
      const fromB64 = (s) => decodeURIComponent(escape(atob(s)));
      function xorBytes(text, seed) {
        const data = new TextEncoder().encode(text),
          key = new TextEncoder().encode(seed),
          out = new Uint8Array(data.length);
        for (let i = 0; i < data.length; i++)
          out[i] = data[i] ^ key[i % key.length];
        let bin = "";
        out.forEach((b) => (bin += String.fromCharCode(b)));
        return btoa(bin);
      }
      function unxorBytes(b64, seed) {
        const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
          key = new TextEncoder().encode(seed),
          out = new Uint8Array(data.length);
        for (let i = 0; i < data.length; i++)
          out[i] = data[i] ^ key[i % key.length];
        return new TextDecoder().decode(out);
      }
      function copy(text) {
        if (navigator.clipboard && navigator.clipboard.writeText)
          navigator.clipboard.writeText(text).then(
            () => status("link copied"),
            () => fallback(text),
          );
        else fallback(text);
      }
      function fallback(text) {
        const t = document.createElement("textarea");
        t.value = text;
        document.body.appendChild(t);
        t.select();
        try {
          document.execCommand("copy");
          status("link copied");
        } catch (e) {
          status("copy failed");
        }
        t.remove();
      }
      function share(priv, seed) {
        const d = current(),
          payload = JSON.stringify({ t: d.title, h: d.html }),
          base = location.origin + location.pathname;
        copy(
          priv
            ? base + "#p=" + encodeURIComponent(xorBytes(payload, seed))
            : base + "#s=" + toB64(payload),
        );
        closeModal();
      }
      function openShared(o) {
        const d = freshDoc(o.h || textToHtml(o.x || ""), o.t);
        state.docs.unshift(d);
        currentId = d.id;
        save();
        render();
        status("shared document opened");
      }
      function readHash() {
        const h = location.hash;
        if (h.startsWith("#s=")) {
          try {
            openShared(JSON.parse(fromB64(h.slice(3))));
          } catch (e) {
            status("bad share link");
          }
          history.replaceState(null, "", location.pathname);
        } else if (h.startsWith("#p=")) {
          const seed = prompt("This is a private link. Enter the seed word:");
          if (seed == null) return;
          try {
            openShared(JSON.parse(unxorBytes(h.slice(3), seed)));
          } catch (e) {
            status("wrong seed word");
          }
          history.replaceState(null, "", location.pathname);
        }
      }

      /* ---------- sound ---------- */
      let audioCtx;
      function playSound(kind) {
        if (!kind || kind === "off") return;
        try {
          audioCtx =
            audioCtx ||
            new (window.AudioContext || window.webkitAudioContext)();
          const o = audioCtx.createOscillator(),
            g = audioCtx.createGain(),
            t = audioCtx.currentTime;
          const c = {
            soft: [220, 0.03, 0.02, "sine"],
            click: [600, 0.02, 0.03, "square"],
            blip: [900, 0.05, 0.03, "sine"],
            typewriter: [140, 0.03, 0.06, "square"],
          }[kind] || [300, 0.03, 0.02, "sine"];
          o.type = c[3];
          o.frequency.setValueAtTime(c[0] + Math.random() * 40, t);
          g.gain.setValueAtTime(c[2], t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + c[1]);
          o.connect(g);
          g.connect(audioCtx.destination);
          o.start(t);
          o.stop(t + c[1]);
        } catch (e) {}
      }

      /* ---------- modals ---------- */
      function openModal(html, setup) {
        $("#modal").innerHTML = html;
        $("#overlay").classList.add("on");
        if (setup) setup($("#modal"));
      }
      function closeModal() {
        $("#overlay").classList.remove("on");
        $("#modal").innerHTML = "";
      }
      const KEY_ROWS = [
        ["Documents", "Menu of all commands", "Ctrl+P with nothing selected"],
        [
          "Documents",
          "Documents list",
          "Ctrl+Shift+O · Ctrl+D duplicate · Ctrl+⌫ trash",
        ],
        [
          "Trash",
          "Deleted documents stay 30 days",
          "last row of the documents list",
        ],
        [
          "New document",
          "Create a blank document",
          "Ctrl+Shift+D or Ctrl+Alt+N",
        ],
        [
          "Import",
          "Import .txt, .md or a backup .json",
          "Ctrl+O or drop file on page",
        ],
        [
          "Blocks",
          "Insert a block (heading, list, to-do, code, table…)",
          "type / at the start of a line",
        ],
        [
          "Markdown",
          "Heading # – ######, hr ---, bullets - / *, numbered 1., to-do - [ ], quote >, code ```",
          "type the marker then a space",
        ],
        [
          "Markdown",
          "Bold **text**, italic *text*, strike ~~text~~, code `text`",
          "type the closing marker",
        ],
        [
          "Share as a link",
          "A link carrying the text; private locks it with a seed word",
          "Ctrl+Shift+S",
        ],
        ["Export as .md / .txt", "Download this document", "Ctrl+S / menu"],
        ["Print or save as PDF", "Print this document", "Ctrl+Shift+P"],
        ["Editor", "Reader / edit mode", "Ctrl+E or the top-right button"],
        ["Editor", "Line numbers", "Ctrl+Shift+U"],
        ["Editor", "Focus mode", "Ctrl+D"],
        ["Editor", "Contents: jump to a heading", "Ctrl+Shift+L"],
        ["Editor", "Spellcheck", "Ctrl+Shift+;"],
        ["Editor", "Fullscreen", "Ctrl+Shift+F"],
        ["Appearance", "Editor font size up / down", "Ctrl + mouse wheel up / down"],
        ["Appearance", "Editor line width wider / narrower", "Alt + mouse wheel up / down"],
        ["Appearance", "Whole UI zoom in / out", "Ctrl++ / Ctrl+-"],
        [
          "Appearance",
          "Theme: default, rosepine, grubbox, dracula, celestial, palenight, monokai",
          "Ctrl+Shift+E",
        ],
        [
          "Appearance",
          "Font: mono (Courier Prime / VT323), sans and serif (Roboto Slab)",
          "Ctrl+Shift+A",
        ],
        ["Appearance", "Cursor: thin / block", "Ctrl+Shift+K"],
        [
          "Appearance",
          "Sounds: off, soft, click, blip, typewriter",
          "Ctrl+Shift+Y",
        ],
        [
          "Appearance",
          "Icon: flaticon (filled) / hero (outline)",
          "menu or Ctrl+P",
        ],
        ["Appearance", "Ripples on an empty page", "menu"],
        ["Editing", "Move the current block up / down", "Alt+↑ / Alt+↓"],
        ["Editing", "Indent / outdent", "Tab / Shift+Tab, or Ctrl+] / Ctrl+["],
        [
          "Editing",
          "This block as a heading 1–6, or plain",
          "Ctrl+Alt+1…6 / Ctrl+Alt+0",
        ],
        [
          "Editing",
          "Link selected words to an address",
          "Ctrl+K, or paste a URL over them",
        ],
        ["Editing", "Tidy: join broken lines, one blank line", "Ctrl+Alt+T"],
        ["Editing", "Undo / Redo", "Ctrl+Z / Ctrl+Y"],
        ["Formatting", "Bold / Italic / Code", "Ctrl+B / Ctrl+I / type `code`"],
        ["Formatting", "Make this block a to-do, and back", "Ctrl+Shift+Enter"],
        ["Formatting", "Tick a to-do", "Ctrl+Enter, or click its box"],
      ];
      function keysDialog() {
        let html = "<h2>Keys</h2><table class='keys'>",
          group = "";
        KEY_ROWS.forEach(([g, a, b]) => {
          if (g !== group) {
            group = g;
            html += "<tr><th colspan='2'>" + g + "</th></tr>";
          }
          html += "<tr><td>" + a + "</td><td>" + b + "</td></tr>";
        });
        html +=
          "</table><p style='color:var(--muted);font-size:12px'>Select text to count only the selection. Click the count to shorten it. WYSIWYG — what you see is what you get.</p><div class='modal-actions'><button class='btn' data-close>close</button></div>";
        openModal(html);
      }
      function aboutDialog() {
        openModal(`<h2><span style="display:inline-flex;width:18px;height:18px;vertical-align:-3px;margin-right:6px">${iconSvg(state.settings.icon)}</span>Nemotype</h2><p>A private place to write.</p>
  <ul><li>You open the page and type — rich text, WYSIWYG.</li>
  <li>Everything you write lives in this browser's own storage. There is no server, no account, nothing is sent out.</li>
  <li>A share link carries the text inside itself. A private link is locked with a seed word Nemotype never sees.</li>
  <li>Type <b>/</b> for Notion-style blocks. Every command has a key: <b>Ctrl+P</b> lists them.</li></ul>
  <p style="color:var(--muted);font-size:12px">A single-file, offline-first notepad. Your data stays in localStorage on this device.</p>
  <div class='modal-actions'><button class='btn' data-close>close</button></div>`);
      }
      const THEME_LABELS = {
        default: "Default",
        rosepine: "Rose Pine",
        grubbox: "Gruvbox",
        dracula: "Dracula",
        celestial: "Celestial",
        palenight: "Palenight",
        monokai: "Monokai",
      };
      function themeDialog() {
        const s = state.settings;
        let h = "<h2>Change theme</h2><h3>Light / dark</h3>";
        h += `<div class='row' data-mode><span class='grow'>mode</span><small>${s.mode} · click to flip</small></div>`;
        h += "<h3>Theme</h3>";
        Object.keys(THEME_LABELS).forEach((t) => {
          h += `<div class='row' data-theme='${t}'><span class='grow'>${THEME_LABELS[t]}</span><small>${t === s.theme ? "current" : ""}</small></div>`;
        });
        h += "<div class='modal-actions'><button class='btn' data-close>close</button></div>";
        openModal(h, (root) => {
          root.querySelector("[data-mode]").onclick = () => {
            toggleTheme();
            themeDialog();
          };
          root.querySelectorAll("[data-theme]").forEach((el) => {
            el.onclick = () => {
              setSetting("theme", el.dataset.theme);
              themeDialog();
            };
          });
        });
      }
      function docListHtml() {
        const fmt = (t) => new Date(t).toLocaleString();
        let h = "<h3>Documents</h3>";
        state.docs.forEach((d) => {
          h += `<div class='row' data-open='${d.id}'><span class='grow'>${esc(d.title)}${d.id === currentId ? " <small>(open)</small>" : ""}<br><small>updated ${fmt(d.updated)}</small></span><button data-dup='${d.id}'>duplicate</button><button data-del='${d.id}'>trash</button></div>`;
        });
        h += "<h3>Trash <small>(kept 30 days)</small></h3>";
        state.trash = state.trash.filter(
          (d) => (d.trashed || 0) > now() - 30 * 24 * 3600 * 1000,
        );
        if (!state.trash.length) h += "<p style='color:var(--muted)'>empty</p>";
        state.trash.forEach((d) => {
          h += `<div class='row'><span class='grow'>${esc(d.title)}<br><small>trashed ${fmt(d.trashed || now())}</small></span><button data-restore='${d.id}'>restore</button><button data-kill='${d.id}'>delete forever</button></div>`;
        });
        h +=
          "<div class='modal-actions'><button class='btn' data-new>+ new document</button><button class='btn' data-today>today</button><button class='btn' data-import>import file</button><button class='btn' data-importbackup>import backup</button><button class='btn' data-zip>export all .md (zip)</button><button class='btn' data-json>export all .json</button><button class='btn danger' data-emptyt>empty trash</button><button class='btn' data-close>close</button></div>";
        return h;
      }
      function renderDocList() {
        $("#modal").innerHTML = "<h2>Documents</h2>" + docListHtml();
      }
      function bindDocList(root) {
        root.querySelectorAll("[data-open]").forEach(
          (el) =>
            (el.onclick = (e) => {
              if (e.target.closest("button")) return;
              selectDoc(el.dataset.open);
            }),
        );
        root.querySelectorAll("[data-dup]").forEach(
          (el) =>
            (el.onclick = (e) => {
              e.stopPropagation();
              duplicateDoc(el.dataset.dup);
            }),
        );
        root.querySelectorAll("[data-del]").forEach(
          (el) =>
            (el.onclick = (e) => {
              e.stopPropagation();
              trashDoc(el.dataset.del);
            }),
        );
        root
          .querySelectorAll("[data-restore]")
          .forEach((el) => (el.onclick = () => restoreDoc(el.dataset.restore)));
        root
          .querySelectorAll("[data-kill]")
          .forEach((el) => (el.onclick = () => killDoc(el.dataset.kill)));
        root.querySelector("[data-new]").onclick = newDoc;
        root.querySelector("[data-today]").onclick = todayDoc;
        root.querySelector("[data-import]").onclick = () => $("#file").click();
        root.querySelector("[data-importbackup]").onclick = () => {
          $("#file").dataset.backup = "1";
          $("#file").click();
        };
        root.querySelector("[data-zip]").onclick = exportAllMdZip;
        root.querySelector("[data-json]").onclick = exportAllJson;
        root.querySelector("[data-emptyt]").onclick = emptyTrash;
      }
      function documentsDialog() {
        openModal("<h2>Documents</h2>" + docListHtml(), bindDocList);
      }
      function contentsDialog() {
        const hs = [];
        [...editor.querySelectorAll("h1,h2,h3,h4,h5,h6")].forEach((el, i) =>
          hs.push([el, i]),
        );
        let h = "<h2>Contents</h2>";
        if (!hs.length)
          h +=
            "<p style='color:var(--muted)'>No headings yet. Type / then heading, or use Ctrl+Alt+1.</p>";
        hs.forEach(([el, i]) => {
          h += `<div class='row' data-i='${i}'><span class='grow'>${esc(el.textContent)}</span><small>${el.tagName.toLowerCase()}</small></div>`;
        });
        h +=
          "<div class='modal-actions'><button class='btn' data-close>close</button></div>";
        openModal(h, (root) =>
          root.querySelectorAll("[data-i]").forEach(
            (el) =>
              (el.onclick = () => {
                closeModal();
                const target = [
                  ...editor.querySelectorAll("h1,h2,h3,h4,h5,h6"),
                ][+el.dataset.i];
                if (target) {
                  target.scrollIntoView({ block: "start" });
                  const r = document.createRange();
                  r.selectNodeContents(target);
                  const s = window.getSelection();
                  s.removeAllRanges();
                  s.addRange(r);
                  editor.focus();
                }
              }),
          ),
        );
      }
      function shareDialog() {
        openModal(
          `<h2>Share as a link</h2><p style="color:var(--muted)">The text travels inside the link. A private link is scrambled with a seed word you choose — keep it secret.</p>
  <h3>Public link</h3><div class='modal-actions' style='justify-content:flex-start'><button class='btn' data-public>Copy public link</button></div>
  <h3>Private link</h3><div style='display:flex;gap:8px'><input type='text' id='seed' placeholder='seed word'></div>
  <div class='modal-actions' style='justify-content:flex-start'><button class='btn' data-private>Copy private link</button><button class='btn' data-close>close</button></div>`,
          (root) => {
            root.querySelector("[data-public]").onclick = () =>
              share(false, "");
            root.querySelector("[data-private]").onclick = () => {
              const s = root.querySelector("#seed").value.trim();
              if (!s) {
                status("enter a seed word");
                return;
              }
              share(true, s);
            };
          },
        );
      }
      function backupDialog() {
        openModal(
          `<h2>Backup</h2><p style="color:var(--muted)">A backup is a .json file with every document and setting. It outlives this browser — keep it somewhere safe.</p>
  <div class='modal-actions' style='justify-content:flex-start'><button class='btn' data-dl>Download backup (.json)</button><button class='btn' data-imp>Import a backup</button><button class='btn' data-md>Export all as .md (zip)</button><button class='btn' data-close>close</button></div>`,
          (root) => {
            root.querySelector("[data-dl]").onclick = exportAllJson;
            root.querySelector("[data-imp]").onclick = () => {
              $("#file").dataset.backup = "1";
              $("#file").click();
            };
            root.querySelector("[data-md]").onclick = exportAllMdZip;
          },
        );
      }
      function menuDialog() {
        const s = state.settings;
        const h = `<h2>Menu</h2><h3>Documents</h3>
  <div class='row' data-c="docs"><span class='grow'>documents…<br><small>manage, duplicate, trash</small></span><small>Ctrl+Shift+O</small></div>
  <div class='row' data-c="new"><span class='grow'>new document</span><small>Ctrl+Shift+D</small></div>
  <div class='row' data-c="today"><span class='grow'>today<br><small>the document for today</small></span></div>
  <div class='row' data-c="import"><span class='grow'>import a file (.txt, .md)…</span><small>Ctrl+O</small></div>
  <div class='row' data-c="importbackup"><span class='grow'>import a backup (.json)…</span></div>
  <div class='row' data-c="zip"><span class='grow'>export everything as .md (zip)</span></div>
  <div class='row' data-c="json"><span class='grow'>export everything as .json</span></div>
  <div class='row' data-c="backup"><span class='grow'>backup…<br><small>a copy that outlives this browser</small></span></div>
  <h3>Document</h3>
  <div class='row' data-c="share"><span class='grow'>share as a link…</span><small>Ctrl+Shift+S</small></div>
  <div class='row' data-c="md"><span class='grow'>export as .md</span><small>Ctrl+S</small></div>
  <div class='row' data-c="txt"><span class='grow'>export as .txt</span></div>
  <div class='row' data-c="print"><span class='grow'>print or save as PDF…</span><small>Ctrl+Shift+P</small></div>
  <div class='row' data-c="tidy"><span class='grow'>tidy<br><small>join broken lines, one blank line</small></span><small>Ctrl+Alt+T</small></div>
  <h3>Editor</h3>
  <div class='row' data-c="lines"><span class='grow'>line numbers</span><small>${s.lines ? "on" : "off"} · Ctrl+Shift+U</small></div>
  <div class='row' data-c="focus"><span class='grow'>focus mode</span><small>${s.focus ? "on" : "off"} · Ctrl+D</small></div>
  <div class='row' data-c="contents"><span class='grow'>contents…<br><small>headings, click to go there</small></span><small>Ctrl+Shift+L</small></div>
  <div class='row' data-c="spell"><span class='grow'>spellcheck</span><small>${s.spellcheck ? "on" : "off"} · Ctrl+Shift+;</small></div>
  <div class='row' data-c="full"><span class='grow'>fullscreen</span><small>Ctrl+Shift+F</small></div>
  <h3>Appearance</h3>
  <div class='row' data-c="size"><span class='grow'>size</span><small>${s.fs}px · Ctrl+wheel</small></div>
  <div class='row' data-c="linewidth"><span class='grow'>line width</span><small>${s.lineWidth ? s.lineWidth + "px" : "full"} · Alt+wheel</small></div>
  <div class='row' data-c="zoomin"><span class='grow'>UI zoom in</span><small>${s.uiZoom}% · Ctrl++</small></div>
  <div class='row' data-c="zoomout"><span class='grow'>UI zoom out</span><small>Ctrl+-</small></div>
  <div class='row' data-c="theme"><span class='grow'>theme</span><small>${s.theme} · Ctrl+Shift+E</small></div>
  <div class='row' data-c="mode"><span class='grow'>light / dark</span><small>${s.mode}</small></div>
  <div class='row' data-c="font"><span class='grow'>font</span><small>${s.font} · Ctrl+Shift+A</small></div>
  <div class='row' data-c="monofont"><span class='grow'>mono font<br><small>Courier Prime / VT323</small></span><small>${s.monoFont}</small></div>
  <div class='row' data-c="cursor"><span class='grow'>cursor</span><small>${s.cursor} · Ctrl+Shift+K</small></div>
  <div class='row' data-c="sound"><span class='grow'>key sounds</span><small>${s.sound} · Ctrl+Shift+Y</small></div>
  <div class='row' data-c="icon"><span class='grow'>icon</span><small>${s.icon}</small></div>
  <div class='row' data-c="ripples"><span class='grow'>ripples<br><small>animation on an empty page</small></span><small>${s.ripples}</small></div>
  <h3>Help</h3><div class='row' data-c="keys"><span class='grow'>keys<br><small>keyboard shortcuts</small></span></div>
  <div class='row' data-c="about"><span class='grow'>about</span></div>
  <div class='modal-actions'><button class='btn' data-close>close</button></div>`;
        const actions = {
          docs: documentsDialog,
          new: newDoc,
          today: todayDoc,
          import: () => $("#file").click(),
          importbackup: () => {
            $("#file").dataset.backup = "1";
            $("#file").click();
          },
          zip: exportAllMdZip,
          json: exportAllJson,
          backup: backupDialog,
          share: shareDialog,
          md: () => exportCurrent("md", "text/markdown;charset=utf-8"),
          txt: () => exportCurrent("txt", "text/plain;charset=utf-8"),
          print: () => {
            closeModal();
            window.print();
          },
          tidy: doTidy,
          lines: () => setSetting("lines", !s.lines),
          focus: () => setSetting("focus", !s.focus),
          contents: contentsDialog,
          spell: () => setSetting("spellcheck", !s.spellcheck),
          full: toggleFullscreen,
          zoomin: () => zoomUI(10),
          zoomout: () => zoomUI(-10),
          linewidth: () => resizeLineWidth(40),
          size: () => {
            const opts = ["s", "m", "l"],
              next = opts[(opts.indexOf(s.size) + 1) % opts.length];
            setSize(next);
            menuDialog();
          },
          theme: themeDialog,
          mode: () => {
            toggleTheme();
            menuDialog();
          },
          font: () => mc("font", ["mono", "sans", "serif"]),
          monofont: () => mc("monoFont", ["courier", "vt323"]),
          cursor: () => mc("cursor", ["thin", "block"]),
          sound: () =>
            mc("sound", ["off", "soft", "click", "blip", "typewriter"]),
          icon: () => mc("icon", ["flaticon", "hero"]),
          ripples: () => mc("ripples", ["off", "on"]),
          keys: keysDialog,
          about: aboutDialog,
        };
        openModal(h, (root) =>
          root
            .querySelectorAll("[data-c]")
            .forEach((el) => (el.onclick = () => actions[el.dataset.c]())),
        );
      }
      function toggleFullscreen() {
        if (!document.fullscreenElement)
          document.documentElement
            .requestFullscreen()
            .catch(() => status("fullscreen blocked"));
        else document.exitFullscreen();
      }

      /* ---------- command palette (Ctrl+P) ---------- */
      const COMMANDS = [];
      const define = (name, hint, key, fn) =>
        COMMANDS.push({ name, hint, key, fn });
      function buildCommands() {
        COMMANDS.length = 0;
        define("Menu", "all commands", "Ctrl+P", () => menuDialog());
        define("Change theme…", "choose a theme", "", openThemePalette);
        define("Light / dark mode", "toggle", "", toggleTheme);
        define("Undo", "", "Ctrl+Z", undo);
        define("Redo", "", "Ctrl+Y", redo);
        define("Reader mode", "", "", () => setMode("reader"));
        define("Edit mode", "", "", () => setMode("edit"));
        define(
          "Documents…",
          "manage, duplicate, trash",
          "Ctrl+Shift+O",
          documentsDialog,
        );
        define("New document", "", "Ctrl+Shift+D", newDoc);
        define("Today's document", "", "", todayDoc);
        define("Import a file", "txt, md, json", "Ctrl+O", () =>
          $("#file").click(),
        );
        define("Export all as .md (zip)", "", "", exportAllMdZip);
        define("Export all as .json", "", "", exportAllJson);
        define("Backup…", "download a copy", "", backupDialog);
        define("Share as a link", "", "Ctrl+Shift+S", shareDialog);
        define("Export as .md", "download", "Ctrl+S", () =>
          exportCurrent("md", "text/markdown;charset=utf-8"),
        );
        define("Export as .txt", "download", "", () =>
          exportCurrent("txt", "text/plain;charset=utf-8"),
        );
        define("Print / save as PDF", "", "Ctrl+Shift+P", () => window.print());
        define("Tidy", "join broken lines", "Ctrl+Alt+T", doTidy);
        define("Line numbers", "toggle", "Ctrl+Shift+U", () =>
          setSetting("lines", !state.settings.lines),
        );
        define("Focus mode", "toggle", "Ctrl+D", () =>
          setSetting("focus", !state.settings.focus),
        );
        define(
          "Contents…",
          "jump to a heading",
          "Ctrl+Shift+L",
          contentsDialog,
        );
        define("Spellcheck", "toggle", "Ctrl+Shift+;", () =>
          setSetting("spellcheck", !state.settings.spellcheck),
        );
        define("Fullscreen", "toggle", "Ctrl+Shift+F", toggleFullscreen);
        define("Keys", "keyboard shortcuts", "", keysDialog);
        define("About", "", "", aboutDialog);
      }
      let palIndex = 0,
        palItems = [],
        palettePool = [];
      function themeItems() {
        const items = [
          { name: "← Back", hint: "all commands", key: "", fn: openPalette },
        ];
        Object.keys(THEME_LABELS).forEach((t) => {
          items.push({
            name: THEME_LABELS[t],
            hint: t === state.settings.theme ? "current" : "",
            key: "",
            fn: () => setSetting("theme", t),
          });
        });
        items.push({
          name: "Light / dark mode",
          hint: state.settings.mode,
          key: "",
          fn: () => {
            toggleTheme();
            openThemePalette();
          },
        });
        return items;
      }
      function openPalette() {
        buildCommands();
        palettePool = COMMANDS;
        palIndex = 0;
        $("#pinput").value = "";
        drawPalette();
        $("#palette").classList.add("on");
        $("#pinput").focus();
      }
      function openThemePalette() {
        palettePool = themeItems();
        palIndex = 0;
        $("#pinput").value = "";
        drawPalette();
        $("#palette").classList.add("on");
        $("#pinput").focus();
      }
      function closePalette() {
        $("#palette").classList.remove("on");
      }
      function drawPalette() {
        const q = $("#pinput").value.toLowerCase();
        palItems = palettePool.filter((c) =>
          (c.name + " " + c.hint + " " + c.key).toLowerCase().includes(q),
        );
        palIndex = Math.min(palIndex, Math.max(0, palItems.length - 1));
        $("#plist").innerHTML =
          palItems
            .map(
              (c, i) =>
                `<div class='row ${i === palIndex ? "sel" : ""}' data-i='${i}'><span class='grow'>${c.name}</span><small>${c.key || c.hint}</small></div>`,
            )
            .join("") ||
          "<p style='padding:8px;color:var(--muted)'>no commands</p>";
        $("#plist")
          .querySelectorAll("[data-i]")
          .forEach(
            (el) =>
              (el.onclick = (ev) => {
                ev.stopPropagation();
                runPal(+el.dataset.i);
              }),
          );
        highlightPal(false);
      }
      function highlightPal(scroll) {
        const rows = $("#plist").querySelectorAll("[data-i]");
        rows.forEach((el, i) => el.classList.toggle("sel", i === palIndex));
        if (scroll && rows[palIndex])
          rows[palIndex].scrollIntoView({ block: "nearest" });
      }
      function runPal(i) {
        const c = palItems[i];
        if (!c) return;
        closePalette();
        c.fn();
      }
      function movePal(d) {
        if (!palItems.length) return;
        palIndex = (palIndex + d + palItems.length) % palItems.length;
        highlightPal(true);
      }

      /* ---------- Notion-style slash menu ---------- */
      const SLASH_ITEMS = [
        { n: "Text", d: "Plain text", i: "T", f: () => fmt("p") },
        {
          n: "Heading 1",
          d: "Big section heading",
          i: "H1",
          f: () => fmt("h1"),
        },
        {
          n: "Heading 2",
          d: "Medium section heading",
          i: "H2",
          f: () => fmt("h2"),
        },
        {
          n: "Heading 3",
          d: "Small section heading",
          i: "H3",
          f: () => fmt("h3"),
        },
        {
          n: "Bulleted list",
          d: "A simple bulleted list",
          i: "•",
          f: () => fmt("ul"),
        },
        {
          n: "Numbered list",
          d: "A list with numbering",
          i: "1.",
          f: () => fmt("ol"),
        },
        {
          n: "To-do list",
          d: "Track tasks with a checkbox",
          i: "☑",
          f: () => fmt("todo"),
        },
        { n: "Quote", d: "Capture a quote", i: "❝", f: () => fmt("quote") },
        {
          n: "Code",
          d: "Inline or block code",
          i: "</>",
          f: () => fmt("code"),
        },
        {
          n: "Divider",
          d: "Visually separate blocks",
          i: "—",
          f: () => exec("insertHTML", "<hr>"),
        },
        {
          n: "Table",
          d: "Add a simple table",
          i: "▦",
          f: () =>
            exec(
              "insertHTML",
              "<table><tbody><tr><td> </td><td> </td></tr><tr><td> </td><td> </td></tr></tbody></table><p><br></p>",
            ),
        },
        {
          n: "Callout",
          d: "Make writing stand out",
          i: "💡",
          f: () =>
            exec("insertHTML", '<div class="callout">💡 </div><p><br></p>'),
        },
        {
          n: "Date",
          d: "Insert today's date",
          i: "▦",
          f: () => exec("insertText", new Date().toISOString().slice(0, 10)),
        },
        {
          n: "Time",
          d: "Insert the current time",
          i: "◷",
          f: () => exec("insertText", new Date().toTimeString().slice(0, 5)),
        },
      ];
      let slashActive = false,
        slashIdx = 0,
        slashMatches = [];
      function currentBlockText() {
        const b = block();
        if (!b) return "";
        const s = window.getSelection();
        if (!s || !s.rangeCount || !b.contains(s.anchorNode)) return "";
        const r = s.getRangeAt(0).cloneRange();
        r.selectNodeContents(b);
        r.setEnd(s.anchorNode, s.anchorOffset);
        return r.toString();
      }
      function checkSlash() {
        const text = currentBlockText(),
          m = text.match(/(?:^|\s)\/(\w*)$/);
        const box = $("#slash");
        if (!m) {
          box.classList.remove("on");
          slashActive = false;
          return;
        }
        slashMatches = SLASH_ITEMS.filter((it) =>
          it.n.toLowerCase().includes(m[1].toLowerCase()),
        );
        if (!slashMatches.length) {
          box.classList.remove("on");
          slashActive = false;
          return;
        }
        slashActive = true;
        slashIdx = 0;
        drawSlash();
        const b = block(),
          rect = b ? b.getBoundingClientRect() : editor.getBoundingClientRect();
        box.style.left = Math.min(rect.left, window.innerWidth - 266) + "px";
        box.style.top =
          Math.min(rect.bottom + 4, window.innerHeight - 320) + "px";
        box.classList.add("on");
      }
      function drawSlash() {
        const box = $("#slash");
        box.innerHTML =
          "<div class='label'>Basic blocks</div>" +
          slashMatches
            .map(
              (it, i) =>
                `<div class='row ${i === slashIdx ? "sel" : ""}' data-s='${i}'><span class='ico'>${it.i}</span><span class='grow'>${it.n}<small>${it.d}</small></span></div>`,
            )
            .join("");
        box
          .querySelectorAll("[data-s]")
          .forEach(
            (el) => (el.onclick = () => runSlash(slashMatches[+el.dataset.s])),
          );
      }
      function runSlash(item) {
        if (!item) return;
        const b = block();
        if (b) {
          const s = window.getSelection(),
            r = s.getRangeAt(0);
          r.selectNodeContents(b);
          r.deleteContents();
          s.removeAllRanges();
          s.addRange(r);
        }
        $("#slash").classList.remove("on");
        slashActive = false;
        editor.focus();
        item.f();
      }
      function moveSlash(d) {
        if (!slashMatches.length) return;
        slashIdx = (slashIdx + d + slashMatches.length) % slashMatches.length;
        drawSlash();
      }

      /* ---------- live markdown shortcuts ---------- */
      function setCaret(node, offset) {
        const r = document.createRange();
        r.setStart(node, offset);
        r.collapse(true);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
      }
      function caretAtEnd(node) {
        const r = document.createRange();
        r.selectNodeContents(node);
        r.collapse(false);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
      }
      function markdownBlock() {
        const b = block();
        if (!b || b === editor) return;
        const s = window.getSelection();
        if (!s || !s.rangeCount || !b.contains(s.anchorNode)) return;
        const text = b.textContent;
        if (/^(-{3,}|\*{3,}|_{3,})$/.test(text)) {
          const hr = document.createElement("hr"),
            tail = document.createElement("div");
          tail.appendChild(document.createElement("br"));
          b.replaceWith(hr, tail);
          caretAtEnd(tail);
          return;
        }
        let m = text.match(/^(#{1,6})\s$/);
        if (m) {
          b.textContent = "";
          caretAtEnd(b);
          document.execCommand("formatBlock", false, "h" + m[1].length);
          return;
        }
        if (/^[-*+]\s+\[[ xX]\]\s*$/.test(text)) {
          const wrap = document.createElement("div");
          wrap.className = "todo";
          const cb = document.createElement("input");
          cb.type = "checkbox";
          wrap.append(cb, document.createTextNode("\u00a0"));
          b.replaceWith(wrap);
          caretAtEnd(wrap);
          return;
        }
        if (/^[-*+]\s$/.test(text)) {
          b.textContent = "";
          caretAtEnd(b);
          document.execCommand("insertUnorderedList");
          return;
        }
        if (/^\d+[.)]\s$/.test(text)) {
          b.textContent = "";
          caretAtEnd(b);
          document.execCommand("insertOrderedList");
          return;
        }
        if (/^>\s$/.test(text)) {
          b.textContent = "";
          caretAtEnd(b);
          document.execCommand("formatBlock", false, "blockquote");
          return;
        }
        if (/^```$/.test(text)) {
          const pre = document.createElement("pre"),
            code = document.createElement("code");
          pre.appendChild(code);
          code.appendChild(document.createElement("br"));
          b.replaceWith(pre);
          caretAtEnd(code);
        }
      }
      function markdownInline() {
        const s = window.getSelection();
        if (!s || !s.rangeCount) return;
        const node = s.anchorNode;
        if (!node || node.nodeType !== 3 || !editor.contains(node)) return;
        if (node.parentElement.closest("pre,code")) return;
        const text = node.textContent, off = s.anchorOffset;
        const rules = [
          [/\*\*([^*\n]+)\*\*/g, "strong"],
          [/__([^_\n]+)__/g, "strong"],
          [/~~([^~\n]+)~~/g, "del"],
          [/`([^`\n]+)`/g, "code"],
          [/\*([^*\n]+)\*/g, "em"],
          [/_([^_\n]+)_/g, "em"],
        ];
        let best = null;
        rules.forEach(([re, tag]) => {
          re.lastIndex = 0;
          let m;
          while ((m = re.exec(text))) {
            const end = m.index + m[0].length;
            if (end <= off && (!best || m.index < best.m.index))
              best = { m, tag };
          }
        });
        if (!best) return;
        const { m, tag } = best;
        const r = document.createRange();
        r.setStart(node, m.index);
        r.setEnd(node, m.index + m[0].length);
        r.deleteContents();
        const el = document.createElement(tag);
        el.textContent = m[1];
        r.insertNode(el);
        const after = document.createTextNode(text.slice(m.index + m[0].length));
        el.after(after);
        setCaret(after, 0);
      }
      function markdownShortcuts() {
        if (!slashActive) markdownBlock();
        markdownInline();
      }

      /* ---------- events ---------- */
      editor.addEventListener("input", () => {
        markdownShortcuts();
        highlightCode();
        const d = current();
        if (!d) return;
        d.html = editor.innerHTML;
        d.text = htmlToText(d.html);
        d.title = titleOf(d.text);
        d.updated = now();
        save();
        lineNumbers(d.text);
        updateCount();
        document.body.classList.toggle("empty", d.text.length === 0);
        status("saving…");
        clearTimeout(statusTimer);
        statusTimer = setTimeout(() => status("saved"), 500);
        playSound(state.settings.sound);
        checkSlash();
      });
      editor.addEventListener(
        "wheel",
        (e) => {
          if (e.altKey) {
            e.preventDefault();
            resizeLineWidth(e.deltaY < 0 ? 40 : -40);
            return;
          }
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          resizeFont(e.deltaY < 0 ? 1 : -1);
        },
        { passive: false },
      );
      editor.addEventListener("blur", () => {
        highlightCode();
        const d = current();
        if (d) {
          d.html = editor.innerHTML;
          save();
        }
      });
      editor.addEventListener("scroll", () => {
        gutter.scrollTop = editor.scrollTop;
      });
      document.addEventListener("selectionchange", () => {
        if (document.activeElement === editor) updateCount();
      });
      editor.addEventListener("click", (e) => {
        const cb = e.target.closest(".todo input[type=checkbox]");
        if (cb) {
          editor.dispatchEvent(new Event("input"));
        }
      });
      $("#themeToggle").addEventListener("click", toggleTheme);
      $("#modeToggle").addEventListener("click", toggleMode);
      $("#cmdHint").addEventListener("click", openPalette);
      document.addEventListener("click", (e) => {
        if (e.target.closest("[data-close]")) closeModal();
        if (e.target.id === "overlay") closeModal();
        if (
          $("#palette").classList.contains("on") &&
          !e.target.closest("#palette")
        )
          closePalette();
        if (slashActive && !e.target.closest("#slash"))
          $("#slash").classList.remove("on");
      });
      $("#countBtn").onclick = () => {
        setSetting("shortCount", !state.settings.shortCount);
        updateCount();
      };
      $("#file").addEventListener("change", (e) => {
        const f = e.target.files[0];
        if (!f) return;
        if (e.target.dataset.backup) readText(f).then(importBackup);
        else importFile(f);
        e.target.value = "";
        delete e.target.dataset.backup;
      });
      document.addEventListener("keydown", (e) => {
        const mod = e.ctrlKey || e.metaKey,
          k = e.key.toLowerCase();
        if (e.key === "Escape") {
          if ($("#palette").classList.contains("on")) closePalette();
          else if ($("#slash").classList.contains("on")) {
            $("#slash").classList.remove("on");
            slashActive = false;
          } else closeModal();
          return;
        }
        if ($("#palette").classList.contains("on")) {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            movePal(1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            movePal(-1);
          } else if (e.key === "Home") {
            e.preventDefault();
            palIndex = 0;
            highlightPal(true);
          } else if (e.key === "End") {
            e.preventDefault();
            palIndex = palItems.length - 1;
            highlightPal(true);
          } else if (e.key === "PageDown") {
            e.preventDefault();
            palIndex = Math.min(palIndex + 8, palItems.length - 1);
            highlightPal(true);
          } else if (e.key === "PageUp") {
            e.preventDefault();
            palIndex = Math.max(palIndex - 8, 0);
            highlightPal(true);
          } else if (e.key === "Tab") {
            e.preventDefault();
            movePal(e.shiftKey ? -1 : 1);
          } else if (
            e.key === "Backspace" &&
            !$("#pinput").value &&
            palettePool !== COMMANDS
          ) {
            e.preventDefault();
            openPalette();
          } else if (e.key === "Enter") {
            e.preventDefault();
            runPal(palIndex);
          }
          return;
        }
        if (slashActive) {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            moveSlash(1);
            return;
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            moveSlash(-1);
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            runSlash(slashMatches[slashIdx]);
            return;
          }
        }
        if (mod) {
          if (k === "k") {
            e.preventDefault();
            if (window.getSelection().toString()) fmt("link");
            return;
          }
          if (k === "p") {
            e.preventDefault();
            if (e.shiftKey) window.print();
            else openPalette();
            return;
          }
          const map = {
            "shift+o": documentsDialog,
            "shift+d": newDoc,
            "alt+n": newDoc,
            o: () => $("#file").click(),
            "shift+e": cycleTheme,
            z: undo,
            y: redo,
            "shift+z": redo,
            "shift+a": () => cycle("font", ["mono", "sans", "serif"]),
            "shift+y": () =>
              cycle("sound", ["off", "soft", "click", "blip", "typewriter"]),
            "shift+s": shareDialog,
            s: () => exportCurrent("md", "text/markdown;charset=utf-8"),
            "alt+t": doTidy,
            "shift+u": () => setSetting("lines", !state.settings.lines),
            d: () => setSetting("focus", !state.settings.focus),
            "shift+l": contentsDialog,
            ";": () => setSetting("spellcheck", !state.settings.spellcheck),
            "shift+;": () =>
              setSetting("spellcheck", !state.settings.spellcheck),
            "shift+f": toggleFullscreen,
            "+": () => zoomUI(10),
            "=": () => zoomUI(10),
            "-": () => zoomUI(-10),
            b: () => fmt("bold"),
            i: () => fmt("italic"),
            e: toggleMode,
            "]": () => indent(false),
            "[": () => indent(true),
            "shift+enter": toggleTask,
            enter: tickTask,
          };
          const sig = [e.shiftKey && "shift", e.altKey && "alt", k]
            .filter(Boolean)
            .join("+");
          const fn = map[sig] || map[k];
          if (fn) {
            e.preventDefault();
            fn();
            return;
          }
          if (e.altKey && /^[1-6]$/.test(k)) {
            e.preventDefault();
            fmt("h" + k);
            return;
          }
          if (e.altKey && k === "0") {
            e.preventDefault();
            fmt("p");
            return;
          }
          return;
        }
        if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          moveLine(e.key === "ArrowUp" ? -1 : 1);
          return;
        }
        if (e.key === "Tab") {
          e.preventDefault();
          indent(e.shiftKey);
        }
      });
      $("#pinput").addEventListener("input", () => {
        palIndex = 0;
        drawPalette();
      });

      /* ---------- boot ---------- */
      load();
      applySettings();
      render();
      readHash();
      setMode("edit");
    