(() => {
    "use strict";

    const STORAGE_KEY = "cosmos-ai-conversations-v1";
    const ACTIVE_KEY = "cosmos-ai-active-conversation-v1";
    const root = document.documentElement;
    const conversation = document.getElementById("conversation");
    const welcomeScreen = document.getElementById("welcomeScreen");
    const messageList = document.getElementById("messageList");
    const form = document.getElementById("chatForm");
    const input = document.getElementById("questionInput");
    const sendButton = document.getElementById("sendButton");
    const charCount = document.getElementById("charCount");
    const historyList = document.getElementById("historyList");
    const historyCount = document.getElementById("historyCount");
    const emptyHistory = document.getElementById("emptyHistory");
    const sidebar = document.getElementById("sidebar");
    const mobileScrim = document.getElementById("mobileScrim");
    const settingsDialog = document.getElementById("settingsDialog");
    const reduceMotionToggle = document.getElementById("reduceMotionToggle");

    let chats = loadChats();
    let activeChatId = loadActiveChatId();
    let isProcessing = false;
    let toastTimer;

    if (!chats.some((chat) => chat.id === activeChatId)) activeChatId = null;
    createStarfield();
    renderHistory();
    if (activeChatId) showChat(activeChatId);
    applySavedMotionPreference();

    function loadChats() {
        try {
            const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            if (!Array.isArray(parsed)) return [];
            return parsed.filter((chat) =>
                chat && typeof chat.id === "string" &&
                typeof chat.title === "string" &&
                Array.isArray(chat.messages)
            ).map((chat) => ({
                id: chat.id,
                title: chat.title.slice(0, 80),
                createdAt: Number(chat.createdAt) || Date.now(),
                updatedAt: Number(chat.updatedAt) || Date.now(),
                messages: chat.messages.filter((message) =>
                    message && (message.role === "user" || message.role === "assistant") &&
                    typeof message.content === "string"
                )
            }));
        } catch (error) {
            console.error("Could not read saved COSMOS AI conversations:", error);
            return [];
        }
    }

    function loadActiveChatId() {
        try {
            return localStorage.getItem(ACTIVE_KEY);
        } catch (error) {
            console.error("Could not restore the active COSMOS AI conversation:", error);
            return null;
        }
    }

    function saveChats() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
            if (activeChatId) localStorage.setItem(ACTIVE_KEY, activeChatId);
            else localStorage.removeItem(ACTIVE_KEY);
            renderHistory();
        } catch (error) {
            console.error("Could not save COSMOS AI conversations:", error);
            showToast("Browser storage is unavailable. This conversation may not be saved.");
        }
    }

    function showToast(message) {
        let toast = document.querySelector(".app-toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.className = "app-toast";
            toast.setAttribute("role", "status");
            document.body.append(toast);
        }
        toast.textContent = message;
        toast.classList.add("visible");
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 4200);
    }

    function createStarfield() {
        const field = document.getElementById("starField");
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { alpha: true });
        if (!context) return;
        canvas.setAttribute("aria-hidden", "true");
        canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
        field.append(canvas);

        let width = 0;
        let height = 0;
        let stars = [];
        let frame = 0;
        const starCount = 850;

        function resize() {
            const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
            width = field.clientWidth;
            height = field.clientHeight;
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            stars = Array.from({ length: starCount }, () => ({
                x: Math.random() * width,
                y: Math.random() * height,
                radius: Math.random() * 0.8 + 0.18,
                alpha: Math.random() * 0.52 + 0.15,
                phase: Math.random() * Math.PI * 2,
                speed: Math.random() * 0.0007 + 0.0002
            }));
            draw(performance.now());
        }

        function draw(time) {
            context.clearRect(0, 0, width, height);
            const reduceMotion = root.classList.contains("reduce-motion") ||
                window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            for (const star of stars) {
                const shimmer = reduceMotion ? 0 : Math.sin(time * star.speed + star.phase) * 0.19;
                context.globalAlpha = Math.max(0.08, Math.min(0.88, star.alpha + shimmer));
                context.fillStyle = "#d9eaff";
                context.beginPath();
                context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
                context.fill();
            }
            context.globalAlpha = 1;
            if (!reduceMotion) frame = requestAnimationFrame(draw);
        }

        window.addEventListener("resize", resize, { passive: true });
        resize();
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) cancelAnimationFrame(frame);
            else draw(performance.now());
        });
    }

    function makeId() {
        return window.crypto && typeof window.crypto.randomUUID === "function"
            ? window.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    function currentChat() {
        return chats.find((chat) => chat.id === activeChatId) || null;
    }

    function renderHistory() {
        historyList.replaceChildren();
        const ordered = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
        historyCount.textContent = String(ordered.length);
        emptyHistory.hidden = ordered.length > 0;

        for (const chat of ordered) {
            const row = document.createElement("div");
            row.className = `history-item${chat.id === activeChatId ? " active" : ""}`;

            const select = document.createElement("button");
            select.type = "button";
            select.className = "history-select";
            select.setAttribute("aria-label", `Open conversation: ${chat.title}`);
            select.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/></svg>';
            const title = document.createElement("span");
            title.textContent = chat.title;
            select.append(title);
            select.addEventListener("click", () => {
                if (isProcessing) return;
                activeChatId = chat.id;
                saveChats();
                showChat(chat.id);
                closeMobileNavigation();
            });

            const actions = document.createElement("div");
            actions.className = "history-actions";
            actions.append(
                createHistoryAction("Rename conversation", "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z", () => renameChat(chat.id)),
                createHistoryAction("Delete conversation", "M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v6m4-6v6", () => deleteChat(chat.id))
            );
            row.append(select, actions);
            historyList.append(row);
        }
    }

    function createHistoryAction(label, path, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "history-action";
        button.setAttribute("aria-label", label);
        button.title = label;
        const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        icon.setAttribute("viewBox", "0 0 24 24");
        icon.setAttribute("aria-hidden", "true");
        const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
        shape.setAttribute("d", path);
        icon.append(shape);
        button.append(icon);
        button.addEventListener("click", action);
        return button;
    }

    function renameChat(chatId) {
        const chat = chats.find((item) => item.id === chatId);
        if (!chat) return;
        const newTitle = window.prompt("Rename this conversation", chat.title);
        if (newTitle === null) return;
        const title = newTitle.trim().slice(0, 80);
        if (!title) {
            showToast("A conversation name cannot be empty.");
            return;
        }
        chat.title = title;
        chat.updatedAt = Date.now();
        saveChats();
    }

    function deleteChat(chatId) {
        const chat = chats.find((item) => item.id === chatId);
        if (!chat || !window.confirm(`Delete "${chat.title}"? This cannot be undone.`)) return;
        chats = chats.filter((item) => item.id !== chatId);
        if (activeChatId === chatId) {
            activeChatId = null;
            showWelcome();
        }
        saveChats();
    }

    function showWelcome() {
        welcomeScreen.hidden = false;
        messageList.classList.remove("visible");
        messageList.replaceChildren();
        conversation.scrollTop = 0;
    }

    function showChat(chatId) {
        const chat = chats.find((item) => item.id === chatId);
        if (!chat) {
            showWelcome();
            return;
        }
        welcomeScreen.hidden = true;
        messageList.classList.add("visible");
        messageList.replaceChildren();
        chat.messages.forEach((message) => appendMessage(message.role, message.content));
        scrollToLatest();
    }

    function createChat() {
        activeChatId = null;
        showWelcome();
        saveChats();
        input.value = "";
        updateComposer();
        closeMobileNavigation();
        input.focus();
    }

    function appendMessage(role, content, options = {}) {
        const message = document.createElement("article");
        message.className = `message ${role === "user" ? "user-message" : "assistant-message"}${options.error ? " error-message" : ""}`;
        const avatar = document.createElement("div");
        avatar.className = "message-avatar";
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = role === "user" ? "✧" : "✦";

        const contentWrap = document.createElement("div");
        contentWrap.className = "message-content";
        const meta = document.createElement("div");
        meta.className = "message-meta";
        const name = document.createElement("span");
        name.textContent = role === "user" ? "YOU" : "COSMOS AI";
        const time = document.createElement("time");
        time.className = "message-time";
        time.dateTime = new Date().toISOString();
        time.textContent = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date());
        meta.append(name, time);

        const bubble = document.createElement("div");
        bubble.className = "message-bubble";
        if (role === "assistant") renderMarkdown(bubble, content);
        else bubble.textContent = content;
        contentWrap.append(meta, bubble);
        message.append(avatar, contentWrap);
        messageList.append(message);
        return message;
    }

    function renderMarkdown(container, markdown) {
        const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
        let index = 0;
        while (index < lines.length) {
            const line = lines[index];
            if (!line.trim()) {
                index += 1;
                continue;
            }

            if (/^\s*```/.test(line)) {
                const codeLines = [];
                index += 1;
                while (index < lines.length && !/^\s*```/.test(lines[index])) {
                    codeLines.push(lines[index]);
                    index += 1;
                }
                if (index < lines.length) index += 1;
                const pre = document.createElement("pre");
                const code = document.createElement("code");
                code.textContent = codeLines.join("\n");
                pre.append(code);
                container.append(pre);
                continue;
            }

            const heading = line.match(/^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/);
            if (heading) {
                const element = document.createElement(heading[1].length === 1 ? "h2" : "h3");
                appendInlineMarkdown(element, heading[2]);
                container.append(element);
                index += 1;
                continue;
            }

            if (/^\s*>\s?/.test(line)) {
                const quote = document.createElement("blockquote");
                while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
                    if (quote.childNodes.length) quote.append(document.createElement("br"));
                    appendInlineMarkdown(quote, lines[index].replace(/^\s*>\s?/, ""));
                    index += 1;
                }
                container.append(quote);
                continue;
            }

            const listMatch = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.+)$/);
            if (listMatch) {
                const ordered = /^\s*\d+\./.test(line);
                const list = document.createElement(ordered ? "ol" : "ul");
                while (index < lines.length) {
                    const itemMatch = lines[index].match(/^\s*(?:[-*+]|\d+\.)\s+(.+)$/);
                    if (!itemMatch || /^\s*\d+\./.test(lines[index]) !== ordered) break;
                    const item = document.createElement("li");
                    appendInlineMarkdown(item, itemMatch[1]);
                    list.append(item);
                    index += 1;
                }
                container.append(list);
                continue;
            }

            const paragraph = document.createElement("p");
            while (index < lines.length && lines[index].trim() &&
                !/^\s*```/.test(lines[index]) &&
                !/^\s{0,3}#{1,3}\s+/.test(lines[index]) &&
                !/^\s*>\s?/.test(lines[index]) &&
                !/^\s*(?:[-*+]|\d+\.)\s+/.test(lines[index])) {
                if (paragraph.childNodes.length) paragraph.append(document.createElement("br"));
                appendInlineMarkdown(paragraph, lines[index]);
                index += 1;
            }
            container.append(paragraph);
        }
    }

    function appendInlineMarkdown(parent, text) {
        const tokens = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_)/g;
        let cursor = 0;
        let match;
        while ((match = tokens.exec(text)) !== null) {
            if (match.index > cursor) parent.append(document.createTextNode(text.slice(cursor, match.index)));
            const token = match[0];
            let element;
            let value;
            if (token.startsWith("**") || token.startsWith("__")) {
                element = document.createElement("strong");
                value = token.slice(2, -2);
            } else if (token.startsWith("`")) {
                element = document.createElement("code");
                value = token.slice(1, -1);
            } else {
                element = document.createElement("em");
                value = token.slice(1, -1);
            }
            element.textContent = value;
            parent.append(element);
            cursor = match.index + token.length;
        }
        if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
    }

    function addToConversation(role, content) {
        let chat = currentChat();
        if (!chat) {
            chat = {
                id: makeId(),
                title: role === "user" ? content.slice(0, 42).trim() : "New conversation",
                createdAt: Date.now(),
                updatedAt: Date.now(),
                messages: []
            };
            if (chat.title.length === 42) chat.title = `${chat.title.slice(0, 39)}...`;
            chats.push(chat);
            activeChatId = chat.id;
        }
        chat.messages.push({ role, content });
        chat.updatedAt = Date.now();
        if (role === "user" && chat.messages.filter((message) => message.role === "user").length === 1) {
            chat.title = content.length > 42 ? `${content.slice(0, 39).trim()}...` : content;
        }
        saveChats();
        welcomeScreen.hidden = true;
        messageList.classList.add("visible");
        appendMessage(role, content);
        scrollToLatest();
    }

    function showTyping() {
        const message = document.createElement("article");
        message.className = "message assistant-message typing-message";
        message.setAttribute("aria-label", "COSMOS AI is thinking");
        const avatar = document.createElement("div");
        avatar.className = "message-avatar";
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = "✦";
        const content = document.createElement("div");
        content.className = "message-content";
        const meta = document.createElement("div");
        meta.className = "message-meta";
        const name = document.createElement("span");
        name.textContent = "COSMOS AI";
        const bubble = document.createElement("div");
        bubble.className = "message-bubble typing-bubble";
        bubble.setAttribute("role", "status");
        bubble.setAttribute("aria-label", "Thinking");
        for (let i = 0; i < 3; i += 1) {
            const dot = document.createElement("span");
            dot.className = "typing-dot";
            bubble.append(dot);
        }
        meta.append(name);
        content.append(meta, bubble);
        message.append(avatar, content);
        messageList.append(message);
        scrollToLatest();
        return message;
    }

    async function sendMessage(messageText) {
        const question = messageText.trim();
        if (!question || isProcessing) return;
        isProcessing = true;
        input.value = "";
        resizeInput();
        updateComposer();
        addToConversation("user", question);
        const typing = showTyping();

        try {
            const response = await fetch("/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: question })
            });
            let data;
            try {
                data = await response.json();
            } catch {
                throw new Error("The chatbot returned an unreadable response. Please try again.");
            }
            if (!response.ok) {
                throw new Error(typeof data.answer === "string" && data.answer.trim()
                    ? data.answer
                    : `The chatbot service returned an error (${response.status}). Please try again.`);
            }
            if (!data || typeof data.answer !== "string") {
                throw new Error("The chatbot response did not include an answer. Please try again.");
            }
            typing.remove();
            addToConversation("assistant", data.answer);
        } catch (error) {
            typing.remove();
            console.error("COSMOS AI chat request failed:", error);
            const message = error instanceof TypeError
                ? "Unable to connect to COSMOS AI. Check that the Flask server is running, then try again."
                : error.message;
            appendMessage("assistant", message, { error: true });
            scrollToLatest();
        } finally {
            isProcessing = false;
            updateComposer();
            input.focus();
        }
    }

    function scrollToLatest() {
        requestAnimationFrame(() => { conversation.scrollTop = conversation.scrollHeight; });
    }

    function resizeInput() {
        input.style.height = "auto";
        input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
    }

    function updateComposer() {
        charCount.textContent = `${input.value.length} / 2000`;
        sendButton.disabled = isProcessing || !input.value.trim();
    }

    function closeMobileNavigation() {
        sidebar.classList.remove("mobile-open");
        mobileScrim.classList.remove("visible");
    }

    function openSettings() {
        if (typeof settingsDialog.showModal === "function") settingsDialog.showModal();
        else showToast("Settings are not supported by this browser.");
    }

    function applySavedMotionPreference() {
        try {
            const enabled = localStorage.getItem("cosmos-ai-reduce-motion") === "true";
            reduceMotionToggle.checked = enabled;
            root.classList.toggle("reduce-motion", enabled);
        } catch (error) {
            console.error("Could not load the motion preference:", error);
        }
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        sendMessage(input.value);
    });

    input.addEventListener("input", () => {
        resizeInput();
        updateComposer();
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            if (!sendButton.disabled) form.requestSubmit();
        }
    });

    document.getElementById("newChatButton").addEventListener("click", createChat);
    document.getElementById("collapseButton").addEventListener("click", () => {
        document.body.classList.toggle("sidebar-collapsed");
        const collapsed = document.body.classList.contains("sidebar-collapsed");
        document.getElementById("collapseButton").setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
        document.getElementById("collapseButton").title = collapsed ? "Expand sidebar" : "Collapse sidebar";
    });
    document.getElementById("menuButton").addEventListener("click", () => {
        sidebar.classList.add("mobile-open");
        mobileScrim.classList.add("visible");
    });
    document.getElementById("mobileClose").addEventListener("click", closeMobileNavigation);
    mobileScrim.addEventListener("click", closeMobileNavigation);
    document.getElementById("settingsButton").addEventListener("click", openSettings);
    document.getElementById("topSettingsButton").addEventListener("click", openSettings);
    document.getElementById("closeSettings").addEventListener("click", () => settingsDialog.close());

    document.querySelectorAll("[data-prompt]").forEach((button) => {
        button.addEventListener("click", () => {
            if (isProcessing) return;
            sendMessage(button.dataset.prompt || "");
            closeMobileNavigation();
        });
    });

    reduceMotionToggle.addEventListener("change", () => {
        root.classList.toggle("reduce-motion", reduceMotionToggle.checked);
        try {
            localStorage.setItem("cosmos-ai-reduce-motion", String(reduceMotionToggle.checked));
        } catch (error) {
            console.error("Could not save the motion preference:", error);
            showToast("Could not save your motion preference.");
        }
    });

    document.getElementById("clearHistoryButton").addEventListener("click", () => {
        if (!chats.length) {
            showToast("There are no conversations to clear.");
            return;
        }
        if (!window.confirm("Clear all saved conversations from this browser? This cannot be undone.")) return;
        chats = [];
        activeChatId = null;
        showWelcome();
        saveChats();
        settingsDialog.close();
        showToast("All saved conversations have been cleared.");
    });

    document.addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            createChat();
        }
        if (event.key === "Escape") closeMobileNavigation();
    });

    let pointerFrame = 0;
    window.addEventListener("pointermove", (event) => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || root.classList.contains("reduce-motion")) return;
        cancelAnimationFrame(pointerFrame);
        pointerFrame = requestAnimationFrame(() => {
            const x = (event.clientX / window.innerWidth - 0.5) * 8;
            const y = (event.clientY / window.innerHeight - 0.5) * 8;
            document.getElementById("starField").style.transform = `translate3d(${x}px, ${y}px, 0)`;
        });
    }, { passive: true });
})();
