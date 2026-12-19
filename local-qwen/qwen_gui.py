"""Graphical control panel for the local Qwen 3.6 bridge."""

from __future__ import annotations

import threading
import tkinter as tk
from tkinter import ttk

import qwen_server as server

BG = "#10141c"
PANEL = "#171c27"
INK = "#e8edf5"
MUTED = "#9aa6b8"
GREEN = "#4bb87a"
ROSE = "#c48a84"
AMBER = "#d4a04a"


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Root local Qwen 3.6")
        self.configure(bg=BG)
        self.geometry("640x560")
        self.minsize(560, 500)
        self.busy = False
        server.read_token()
        self._build()
        self.after(400, self.refresh)
        self.protocol("WM_DELETE_WINDOW", self.on_close)

    def _build(self):
        pad = {"padx": 18, "pady": 6}
        title = tk.Label(self, text="Local Qwen 3.6", bg=BG, fg=INK, font=("Segoe UI", 20))
        title.pack(anchor="w", padx=18, pady=(18, 2))
        sub = tk.Label(
            self,
            text="Starts a localhost bridge to Ollama. Only the Abe wallet on /root can use it.",
            bg=BG,
            fg=MUTED,
            font=("Segoe UI", 10),
            wraplength=580,
            justify="left",
        )
        sub.pack(anchor="w", padx=18, pady=(0, 10))

        card = tk.Frame(self, bg=PANEL)
        card.pack(fill="x", padx=18, pady=6)
        self.status = tk.Label(card, text="Checking…", bg=PANEL, fg=AMBER, font=("Segoe UI", 12), anchor="w")
        self.status.pack(fill="x", **pad)
        self.detail = tk.Label(card, text="", bg=PANEL, fg=MUTED, font=("Segoe UI", 10), anchor="w", justify="left")
        self.detail.pack(fill="x", padx=18, pady=(0, 12))

        buttons = tk.Frame(self, bg=BG)
        buttons.pack(fill="x", padx=18, pady=8)
        self.start_btn = self._button(buttons, "Start server", self.start_server)
        self.stop_btn = self._button(buttons, "Stop server", self.stop_server)
        self.load_btn = self._button(buttons, "Load model", self.load_model)
        self.unload_btn = self._button(buttons, "Unload model", self.unload_model)
        self.start_btn.pack(side="left", padx=(0, 8))
        self.stop_btn.pack(side="left", padx=(0, 8))
        self.load_btn.pack(side="left", padx=(0, 8))
        self.unload_btn.pack(side="left")

        token_card = tk.Frame(self, bg=PANEL)
        token_card.pack(fill="x", padx=18, pady=8)
        tk.Label(token_card, text="Pairing token", bg=PANEL, fg=MUTED, font=("Segoe UI", 10)).pack(anchor="w", padx=18, pady=(12, 2))
        row = tk.Frame(token_card, bg=PANEL)
        row.pack(fill="x", padx=18, pady=(0, 12))
        self.token = tk.Entry(row, bg="#0d1118", fg=INK, insertbackground=INK, relief="flat", font=("Consolas", 10))
        self.token.insert(0, server.read_token())
        self.token.configure(state="readonly")
        self.token.pack(side="left", fill="x", expand=True, ipady=6)
        self._button(row, "Copy", self.copy_token).pack(side="left", padx=(8, 0))
        tk.Label(
            token_card,
            text="On chat.useroot.sh, sign in with the Abe wallet, open Settings, Models, and paste this token.",
            bg=PANEL,
            fg=MUTED,
            font=("Segoe UI", 9),
            wraplength=580,
            justify="left",
        ).pack(anchor="w", padx=18, pady=(0, 12))

        tk.Label(self, text="Activity", bg=BG, fg=MUTED, font=("Segoe UI", 10)).pack(anchor="w", padx=18, pady=(8, 2))
        self.log = tk.Text(self, height=10, bg="#0d1118", fg=INK, relief="flat", font=("Consolas", 9), wrap="word")
        self.log.pack(fill="both", expand=True, padx=18, pady=(0, 18))
        self.log.configure(state="disabled")

    def _button(self, parent, text, command):
        return tk.Button(
            parent,
            text=text,
            command=command,
            bg="#243044",
            fg=INK,
            activebackground="#31425c",
            activeforeground=INK,
            relief="flat",
            padx=12,
            pady=6,
            font=("Segoe UI", 10),
        )

    def set_busy(self, busy: bool):
        self.busy = busy
        state = "disabled" if busy else "normal"
        for button in (self.start_btn, self.stop_btn, self.load_btn, self.unload_btn):
            button.configure(state=state)

    def run_bg(self, work, done=None):
        if self.busy:
            return
        self.set_busy(True)

        def runner():
            error = ""
            try:
                work()
            except Exception as exc:
                error = str(exc)
            self.after(0, lambda: self.finish(error, done))

        threading.Thread(target=runner, daemon=True).start()

    def finish(self, error, done):
        self.set_busy(False)
        if error:
            server.log(error)
        if done:
            done()
        self.refresh()

    def start_server(self):
        self.run_bg(server.start_server)

    def stop_server(self):
        def work():
            server.stop_server()
            server.unload_model()

        self.run_bg(work)

    def load_model(self):
        def work():
            if not server.server_running():
                server.start_server()
            server.load_model()

        self.run_bg(work)

    def unload_model(self):
        self.run_bg(server.unload_model)

    def copy_token(self):
        self.clipboard_clear()
        self.clipboard_append(server.read_token())
        server.log("Token copied")
        self.refresh()

    def refresh(self):
        running = server.server_running()
        ollama = server.ollama_up()
        installed = server.model_installed() if ollama else False
        loaded = server.model_loaded() if ollama else False
        if running and loaded:
            self.status.configure(text="Running  ·  model loaded", fg=GREEN)
        elif running:
            self.status.configure(text="Server running  ·  model not loaded", fg=AMBER)
        else:
            self.status.configure(text="Stopped", fg=ROSE)
        lines = [
            "Ollama: " + ("ready" if ollama else "not answering on 127.0.0.1:11434"),
            "Model: " + server.MODEL,
            "Installed: " + ("yes" if installed else "no"),
            "Bridge: http://127.0.0.1:" + str(server.PORT),
        ]
        self.detail.configure(text="\n".join(lines))
        self.log.configure(state="normal")
        self.log.delete("1.0", "end")
        self.log.insert("end", "\n".join(server.recent_log()) or "No activity yet.")
        self.log.configure(state="disabled")
        self.after(1200, self.refresh)

    def on_close(self):
        if server.server_running():
            server.stop_server()
        self.destroy()


if __name__ == "__main__":
    App().mainloop()
