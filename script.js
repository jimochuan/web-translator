// === DOM 元素 ===
const inputText = document.getElementById("inputText");
const outputBox = document.getElementById("outputBox");
const charCount = document.getElementById("charCount");
const statusBar = document.getElementById("statusBar");
const clearBtn = document.getElementById("clearBtn");
const pasteBtn = document.getElementById("pasteBtn");
const copyBtn = document.getElementById("copyBtn");
const swapBtn = document.getElementById("swapBtn");
const urlInput = document.getElementById("urlInput");
const translateUrlBtn = document.getElementById("translateUrlBtn");
const webResult = document.getElementById("webResult");
const webContent = document.getElementById("webContent");
const closeWebResult = document.getElementById("closeWebResult");

// === 状态 ===
let langPair = "en|zh";        // 当前翻译方向
let lastTranslated = "";       // 最后一次翻译的原文（避免重复翻译）
let debounceTimer = null;

// === 实时翻译 ===
inputText.addEventListener("input", () => {
  const text = inputText.value.trim();
  charCount.textContent = text.length;

  clearTimeout(debounceTimer);

  if (!text) {
    outputBox.innerHTML = '<span class="placeholder">翻译结果将在这里显示...</span>';
    statusBar.textContent = "";
    lastTranslated = "";
    return;
  }

  debounceTimer = setTimeout(() => translateText(text), 500);
});

function setStatus(msg, type) {
  statusBar.textContent = msg;
  statusBar.className = "status-bar";
  if (type) statusBar.classList.add(type);
}

async function translateText(text) {
  if (text === lastTranslated) return;

  outputBox.innerHTML = '<span class="translating">⏳ 翻译中...</span>';
  setStatus("翻译中...");

  try {
    const [from, to] = langPair.split("|");

    // 按句子拆分，避免单次请求过长
    const chunks = splitText(text, 500);
    const translatedChunks = [];

    for (const chunk of chunks) {
      const encoded = encodeURIComponent(chunk);
      const url = `https://api.mymemory.translated.net/get?q=${encoded}&langpair=${from}|${to}`;
      const res = await fetch(url);

      if (!res.ok) throw new Error(`API 请求失败 (${res.status})`);

      const data = await res.json();

      if (data.responseStatus === 200 || data.responseStatus === 403) {
        translatedChunks.push(data.responseData.translatedText);
      } else {
        throw new Error(`翻译出错: ${data.responseStatus}`);
      }
    }

    const result = translatedChunks.join(" ");
    outputBox.textContent = result;
    lastTranslated = text;
    setStatus("✓ 翻译完成", "success");
  } catch (err) {
    outputBox.innerHTML = '<span style="color:#e03131;">翻译失败，请稍后重试</span>';
    setStatus("✗ " + err.message, "error");
  }
}

function splitText(text, maxLen) {
  if (text.length <= maxLen) return [text];

  const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
  const chunks = [];
  let current = "";

  for (const sentence of sentences) {
    if ((current + sentence).length > maxLen && current) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current += sentence;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

// === 按钮事件 ===
clearBtn.addEventListener("click", () => {
  inputText.value = "";
  outputBox.innerHTML = '<span class="placeholder">翻译结果将在这里显示...</span>';
  statusBar.textContent = "";
  charCount.textContent = "0";
  lastTranslated = "";
  inputText.focus();
});

pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    inputText.value = text;
    inputText.dispatchEvent(new Event("input"));
  } catch {
    alert("无法读取剪贴板，请手动粘贴 (Ctrl+V)");
  }
});

copyBtn.addEventListener("click", async () => {
  const text = outputBox.textContent;
  if (!text || outputBox.querySelector(".placeholder")) return;
  try {
    await navigator.clipboard.writeText(text);
    setStatus("✓ 已复制到剪贴板", "success");
  } catch {
    setStatus("✗ 复制失败", "error");
  }
});

swapBtn.addEventListener("click", () => {
  langPair = langPair === "en|zh" ? "zh|en" : "en|zh";

  // 更新标签
  const inputLabel = document.querySelector(".panel-input .panel-label");
  const outputLabel = document.querySelector(".panel-output .panel-label");
  inputLabel.textContent = langPair === "en|zh" ? "English" : "中文";
  outputLabel.textContent = langPair === "en|zh" ? "中文翻译" : "English Translation";

  lastTranslated = ""; // 重置以触发重新翻译
  inputText.dispatchEvent(new Event("input"));
});

// === 网页 URL 翻译 ===
translateUrlBtn.addEventListener("click", async () => {
  const url = urlInput.value.trim();
  if (!url) {
    alert("请输入一个网址");
    return;
  }

  translateUrlBtn.disabled = true;
  translateUrlBtn.textContent = "翻译中...";
  webResult.style.display = "block";
  webContent.innerHTML = '<p class="translating">⏳ 正在获取网页内容并翻译...</p>';

  try {
    // 使用 CORS 代理获取网页
    const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
    const res = await fetch(proxyUrl);

    if (!res.ok) throw new Error(`获取网页失败 (${res.status})`);

    const html = await res.text();

    // 提取纯文本
    const doc = new DOMParser().parseFromString(html, "text/html");

    // 移除 script 和 style 标签
    doc.querySelectorAll("script, style, nav, footer, header").forEach(el => el.remove());

    const bodyText = doc.body?.textContent || doc.body?.innerText || "";

    // 清理多余的空白
    const cleaned = bodyText.replace(/\s{3,}/g, "\n\n").trim();

    if (!cleaned) {
      webContent.innerHTML = "<p style='color:#e03131;'>未能提取到网页文本内容</p>";
      return;
    }

    // 翻译（取前 2000 字符作为预览，完整内容可能过长）
    const preview = cleaned.slice(0, 3000);
    const encoded = encodeURIComponent(preview);
    const transRes = await fetch(
      `https://api.mymemory.translated.net/get?q=${encoded}&langpair=en|zh`
    );

    const transData = await transRes.json();

    if (transData.responseStatus === 200 || transData.responseStatus === 403) {
      const translated = transData.responseData.translatedText;
      webContent.innerHTML = `
        <p style="margin-bottom:16px;color:#868e96;font-size:0.85rem;">
          ⚠ 仅展示前 3000 字符翻译结果
        </p>
        <div style="white-space:pre-wrap;">${escapeHtml(translated)}</div>
      `;
    } else {
      webContent.innerHTML = `<p style="color:#e03131;">翻译失败: ${transData.responseStatus}</p>`;
    }
  } catch (err) {
    webContent.innerHTML = `<p style="color:#e03131;">出错: ${escapeHtml(err.message)}。可能是 CORS 限制，建议直接粘贴文本翻译。</p>`;
  } finally {
    translateUrlBtn.disabled = false;
    translateUrlBtn.textContent = "翻译网页";
  }
});

closeWebResult.addEventListener("click", () => {
  webResult.style.display = "none";
  webContent.innerHTML = "";
});

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
