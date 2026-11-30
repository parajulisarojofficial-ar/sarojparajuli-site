/**
 * ============================================================================
 * Saroj Parajuli — Universal Blog Share Utility (js/blog-share.js)
 * One-click clipboard copy, toast confirmation, and multi-platform share modal
 * ============================================================================
 */

(function () {
  'use strict';

  // Inject subtle tactile button & modal micro-interaction styles once
  function injectShareAnimationStyles() {
    if (document.getElementById('sarojShareAnimStyles')) return;
    const style = document.createElement('style');
    style.id = 'sarojShareAnimStyles';
    style.textContent = `
      .bs-btn-anim {
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
        will-change: transform;
      }
      .bs-btn-anim:hover:not(:disabled) { transform: translateY(-1px); }
      .bs-btn-anim:active:not(:disabled) { transform: translateY(0) scale(0.985); }
      @keyframes bsModalIn {
        0% { opacity: 0; transform: translateY(10px) scale(0.98); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      .bs-modal-panel { animation: bsModalIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      @media (prefers-reduced-motion: reduce) {
        .bs-btn-anim, .bs-modal-panel { animation: none !important; transition: none !important; }
        .bs-btn-anim:hover, .bs-btn-anim:active { transform: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  const ICONS = {
    share: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>',
    check: '<svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>',
    copy: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>',
    whatsapp: '<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>',
    x: '<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
    linkedin: '<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/></svg>',
    facebook: '<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>',
    device: '<svg class="w-4 h-4 text-sky-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>',
    close: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>'
  };

  let activeToastTimeout = null;
  const buttonResetTimers = new WeakMap();
  const buttonOriginalHtml = new WeakMap();

  function displayToast(message) {
    let toast = document.getElementById('toastNotification');
    let text = document.getElementById('toastMessage');

    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'toastNotification';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      toast.className = 'fixed bottom-6 right-6 z-[80] transform translate-y-24 opacity-0 transition-all duration-200 px-4 py-3 rounded-xl bg-slate-900 border border-sky-500/35 text-slate-100 text-xs shadow-xl flex items-center gap-2.5 pointer-events-none';
      const dot = document.createElement('span');
      dot.className = 'w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0';
      text = document.createElement('span');
      text.id = 'toastMessage';
      text.textContent = message;
      toast.appendChild(dot);
      toast.appendChild(text);
      document.body.appendChild(toast);
    } else if (text) {
      text.textContent = message;
    }

    if (activeToastTimeout) clearTimeout(activeToastTimeout);

    toast.classList.remove('translate-y-24', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');

    activeToastTimeout = setTimeout(() => {
      toast.classList.remove('translate-y-0', 'opacity-100');
      toast.classList.add('translate-y-24', 'opacity-0');
    }, 3000);
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {}
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.setAttribute('readonly', '');
      document.body.appendChild(textarea);
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return success;
    } catch (e) {
      return false;
    }
  }

  function bindShareModalEvents(modal) {
    if (!modal || modal.dataset.eventsBound === 'true') return;
    modal.dataset.eventsBound = 'true';

    const closeBtn = document.getElementById('closeShareModalBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeShareModal);
    }

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeShareModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
        closeShareModal();
      }
    });

    const copyBtn = document.getElementById('shareModalCopyBtn');
    const urlInput = document.getElementById('shareModalUrlInput');
    const copyFeedback = document.getElementById('shareModalCopyFeedback');
    const copyText = document.getElementById('shareModalCopyText');
    const copyIcon = document.getElementById('shareModalCopyIcon');

    if (copyBtn && urlInput) {
      copyBtn.addEventListener('click', async () => {
        const link = urlInput.value;
        const ok = await copyTextToClipboard(link);
        if (ok) {
          if (copyFeedback) copyFeedback.classList.remove('opacity-0');
          if (copyText) copyText.textContent = 'Copied';
          if (copyIcon) copyIcon.innerHTML = ICONS.check;
          copyBtn.classList.remove('bg-sky-600', 'hover:bg-sky-500');
          copyBtn.classList.add('bg-emerald-600', 'hover:bg-emerald-500');

          displayToast('Article link copied to clipboard.');

          setTimeout(() => {
            if (copyFeedback) copyFeedback.classList.add('opacity-0');
            if (copyText) copyText.textContent = 'Copy Link';
            if (copyIcon) copyIcon.innerHTML = ICONS.copy;
            copyBtn.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');
            copyBtn.classList.add('bg-sky-600', 'hover:bg-sky-500');
          }, 2200);
        }
      });

      urlInput.addEventListener('focus', () => urlInput.select());
    }
  }

  function ensureShareModalExists() {
    injectShareAnimationStyles();

    let modal = document.getElementById('universalShareModal');
    if (modal) {
      bindShareModalEvents(modal);
      return modal;
    }

    modal = document.createElement('div');
    modal.id = 'universalShareModal';
    modal.className = 'fixed inset-0 z-[70] hidden flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm transition-opacity';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'shareModalTitle');

    modal.innerHTML = `
      <div class="bs-modal-panel relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5">
        
        <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-400 flex items-center justify-center">
              ${ICONS.share}
            </div>
            <div>
              <h3 id="shareModalTitle" class="text-base font-bold text-slate-900 dark:text-slate-100">Share Article</h3>
              <p class="text-[11px] font-mono text-slate-500 dark:text-slate-400">sarojparajuli.com.np</p>
            </div>
          </div>
          <button type="button" id="closeShareModalBtn" class="bs-btn-anim p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800" aria-label="Close Share Modal">
            ${ICONS.close}
          </button>
        </div>

        <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
          <span class="text-[10px] font-mono uppercase tracking-wider text-sky-700 dark:text-sky-400 font-semibold block">Selected Article</span>
          <p id="shareModalArticleTitle" class="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug"></p>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Direct Link</span>
            <span id="shareModalCopyFeedback" class="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 opacity-0 transition-opacity">Copied to clipboard</span>
          </div>
          <div class="flex items-center gap-2">
            <input type="text" id="shareModalUrlInput" readonly class="flex-1 px-3.5 py-2.5 rounded-xl text-xs font-mono bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 select-all focus:outline-none focus:ring-2 focus:ring-sky-500" value="">
            <button type="button" id="shareModalCopyBtn" class="bs-btn-anim px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm shrink-0">
              <span id="shareModalCopyIcon">${ICONS.copy}</span>
              <span id="shareModalCopyText">Copy Link</span>
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <span class="text-xs font-medium text-slate-700 dark:text-slate-300 block">Share directly to</span>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <a id="shareWhatsAppBtn" href="#" target="_blank" rel="noopener noreferrer" class="bs-btn-anim flex items-center justify-center gap-2 p-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 font-semibold" title="Share on WhatsApp">
              ${ICONS.whatsapp}
              <span>WhatsApp</span>
            </a>
            <a id="shareTwitterBtn" href="#" target="_blank" rel="noopener noreferrer" class="bs-btn-anim flex items-center justify-center gap-2 p-2.5 rounded-xl bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/5 dark:hover:bg-white/10 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 font-semibold" title="Share on X">
              ${ICONS.x}
              <span>X</span>
            </a>
            <a id="shareLinkedInBtn" href="#" target="_blank" rel="noopener noreferrer" class="bs-btn-anim flex items-center justify-center gap-2 p-2.5 rounded-xl bg-blue-600/10 hover:bg-blue-600/15 text-blue-700 dark:text-blue-400 border border-blue-500/25 font-semibold" title="Share on LinkedIn">
              ${ICONS.linkedin}
              <span>LinkedIn</span>
            </a>
            <a id="shareFacebookBtn" href="#" target="_blank" rel="noopener noreferrer" class="bs-btn-anim flex items-center justify-center gap-2 p-2.5 rounded-xl bg-blue-700/10 hover:bg-blue-700/15 text-blue-800 dark:text-blue-400 border border-blue-600/25 font-semibold" title="Share on Facebook">
              ${ICONS.facebook}
              <span>Facebook</span>
            </a>
          </div>
        </div>

        <div id="nativeShareContainer" class="pt-1">
          <button type="button" id="nativeShareBtn" class="bs-btn-anim w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-2">
            ${ICONS.device}
            <span>More Options / Device Apps</span>
          </button>
        </div>

      </div>
    `;

    document.body.appendChild(modal);
    bindShareModalEvents(modal);
    return modal;
  }

  function closeShareModal() {
    const modal = document.getElementById('universalShareModal');
    if (!modal) return;
    modal.classList.add('hidden');
    const storyModal = document.getElementById('personalStoryModal');
    const storyModalOpen = storyModal && !storyModal.classList.contains('hidden');
    if (!storyModalOpen) {
      document.body.classList.remove('overflow-hidden');
    }
  }

  async function triggerBlogShare(options, triggerButton) {
    const modal = ensureShareModalExists();

    const title = (options && options.title) || document.title || 'Saroj Parajuli';
    let url = (options && options.url) || window.location.href;

    try {
      url = new URL(url, window.location.origin).href;
    } catch (e) {}

    await copyTextToClipboard(url);

    // Animate button cleanly without corrupting original markup on rapid clicks
    if (triggerButton) {
      if (!buttonOriginalHtml.has(triggerButton)) {
        buttonOriginalHtml.set(triggerButton, triggerButton.innerHTML);
      }
      if (buttonResetTimers.has(triggerButton)) {
        clearTimeout(buttonResetTimers.get(triggerButton));
      }

      triggerButton.innerHTML = `${ICONS.check}<span class="font-semibold">Copied</span>`;
      triggerButton.classList.add('ring-2', 'ring-emerald-500/40');

      const timer = setTimeout(() => {
        const orig = buttonOriginalHtml.get(triggerButton);
        if (orig !== undefined) triggerButton.innerHTML = orig;
        triggerButton.classList.remove('ring-2', 'ring-emerald-500/40');
        buttonResetTimers.delete(triggerButton);
      }, 2000);
      buttonResetTimers.set(triggerButton, timer);
    }

    displayToast('Article link copied to clipboard.');

    const titleEl = document.getElementById('shareModalArticleTitle');
    const inputEl = document.getElementById('shareModalUrlInput');
    const waBtn = document.getElementById('shareWhatsAppBtn');
    const twBtn = document.getElementById('shareTwitterBtn');
    const liBtn = document.getElementById('shareLinkedInBtn');
    const fbBtn = document.getElementById('shareFacebookBtn');
    const nativeBtn = document.getElementById('nativeShareBtn');
    const nativeContainer = document.getElementById('nativeShareContainer');

    if (titleEl) titleEl.textContent = title;
    if (inputEl) inputEl.value = url;

    const encodedTitle = encodeURIComponent(title);
    const encodedUrl = encodeURIComponent(url);

    if (waBtn) waBtn.href = `https://api.whatsapp.com/send?text=${encodedTitle}%0A%0A${encodedUrl}`;
    if (twBtn) twBtn.href = `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`;
    if (liBtn) liBtn.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
    if (fbBtn) fbBtn.href = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;

    if (nativeContainer && nativeBtn) {
      if (navigator.share) {
        nativeContainer.classList.remove('hidden');
        nativeBtn.onclick = async () => {
          try {
            await navigator.share({ title, text: title, url });
            displayToast('Shared successfully.');
          } catch (err) {
            if (err.name !== 'AbortError') {
              console.warn('Native share notice:', err);
            }
          }
        };
      } else {
        nativeContainer.classList.add('hidden');
      }
    }

    modal.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
    if (inputEl) {
      setTimeout(() => inputEl.select(), 100);
    }
  }

  window.triggerBlogShare = triggerBlogShare;
  window.openBlogShareModal = triggerBlogShare;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-share-blog], .share-blog-btn, #shareBlogBtn, #shareStoryModalBtn, [data-share-btn]');
    if (!btn) return;

    e.preventDefault();

    const title = btn.getAttribute('data-blog-title') ||
                  btn.getAttribute('data-share-title') ||
                  document.querySelector('h1')?.innerText?.trim() ||
                  document.title;

    let url = btn.getAttribute('data-blog-url') ||
              btn.getAttribute('data-share-url') ||
              window.location.href;

    if (url.startsWith('blogs/') || url.startsWith('/')) {
      url = new URL(url, window.location.origin).href;
    }

    triggerBlogShare({ title, url }, btn);
  });

  function autoEnhanceStandaloneBlog() {
    injectShareAnimationStyles();

    const isBlogPage = !document.getElementById('siteHeader') && (window.location.pathname.includes('/blogs/') || document.querySelector('article#articleBody'));
    if (!isBlogPage) return;

    const existingBtn = document.getElementById('shareBlogBtn') || document.querySelector('.share-blog-btn');
    if (existingBtn) return;

    const controlsContainer = document.getElementById('readerControls') ||
                              document.querySelector('header .flex.items-center.gap-2') ||
                              document.getElementById('fontIncreaseBtn')?.parentElement;

    if (controlsContainer) {
      const shareBtn = document.createElement('button');
      shareBtn.id = 'shareBlogBtn';
      shareBtn.type = 'button';
      shareBtn.className = 'bs-btn-anim px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm inline-flex items-center gap-1.5 ml-1';
      shareBtn.title = 'Share this article';
      shareBtn.innerHTML = `${ICONS.share}<span>Share</span>`;
      controlsContainer.appendChild(shareBtn);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoEnhanceStandaloneBlog);
  } else {
    autoEnhanceStandaloneBlog();
  }

})();
